package com.orbit.controlcenter.mobile

import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.util.Base64
import java.net.InetAddress
import java.net.Proxy
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509TrustManager
import okhttp3.ConnectionSpec
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.TlsVersion
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.bouncycastle.crypto.params.Ed25519PublicKeyParameters
import org.bouncycastle.crypto.signers.Ed25519Signer
import org.bouncycastle.crypto.util.PublicKeyFactory
import org.bouncycastle.crypto.util.SubjectPublicKeyInfoFactory

internal val random = SecureRandom()
internal fun encode(bytes: ByteArray) = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
internal fun decode(s: String) = Base64.getUrlDecoder().decode(s)

internal object Proof {
    fun publicKey(key: Ed25519PrivateKeyParameters) =
        encode(SubjectPublicKeyInfoFactory.createSubjectPublicKeyInfo(key.generatePublicKey()).encoded)
    fun sign(key: Ed25519PrivateKeyParameters, text: String): String {
        require(text.length <= 1024 && (text.startsWith("[\"ORBIT Connect\",1,\"pair\",") ||
            text.startsWith("[\"ORBIT Connect\",1,\"resume\",")))
        val bytes = text.toByteArray()
        return Ed25519Signer().run {
            init(true, key)
            update(bytes, 0, bytes.size)
            encode(generateSignature())
        }
    }
    fun verify(key: String, text: String, signature: String): Boolean {
        require(key.length == 59 && signature.length == 86 && text.length <= 1024)
        val bytes = text.toByteArray()
        return Ed25519Signer().run {
            init(false, PublicKeyFactory.createKey(decode(key)) as Ed25519PublicKeyParameters)
            update(bytes, 0, bytes.size)
            verifySignature(decode(signature))
        }
    }
}

internal class Origin(host: String, port: Int, issuer: String, fingerprint: String) {
    val client: OkHttpClient
    val request: Request
    init {
        val ip = host.split(".").map { it.toInt() }
        require(ip.size == 4 && ip.all { it in 0..255 } && ip.joinToString(".") == host)
        require(ip[0] == 10 || ip[0] == 192 && ip[1] == 168 || ip[0] == 172 && ip[1] in 16..31 ||
            ip[0] == 100 && ip[1] in 64..127)
        require(port in 1024..65535 && issuer.length in 150..2200 && fingerprint.matches(Regex("[0-9a-f]{64}")))
        val address = InetAddress.getByAddress(ip.map { it.toByte() }.toByteArray())
        val root = CertificateFactory.getInstance("X.509")
            .generateCertificate(decode(issuer).inputStream()) as X509Certificate
        require(encode(root.encoded) == issuer && root.basicConstraints >= 0)
        root.checkValidity()
        root.verify(root.publicKey)
        val roots = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
            load(null, null)
            setCertificateEntry("orbit", root)
        }
        val base = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
            .apply { init(roots) }.trustManagers.filterIsInstance<X509TrustManager>().single()
        val verified = object : X509TrustManager by base {
            override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
                base.checkServerTrusted(chain,authType)
                val digest = MessageDigest.getInstance("SHA-256").digest(chain.first().encoded)
                val expected = fingerprint.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
                if (!MessageDigest.isEqual(expected, digest)) throw java.security.cert.CertificateException("Certificate mismatch")
            }
        }
        val context = SSLContext.getInstance("TLS").apply { init(null, arrayOf(verified), random) }
        // Route the certificate's DNS name only to the approved address. Keep OkHttp's hostname validation.
        client = OkHttpClient.Builder()
            .dns(object : okhttp3.Dns {
                override fun lookup(hostname: String): List<InetAddress> {
                    require(hostname == "orbit.local")
                    return listOf(address)
                }
            }).proxy(Proxy.NO_PROXY)
            .sslSocketFactory(context.socketFactory,verified)
            .connectionSpecs(listOf(ConnectionSpec.Builder(ConnectionSpec.MODERN_TLS).tlsVersions(TlsVersion.TLS_1_3).build()))
            .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
            .connectTimeout(7, TimeUnit.SECONDS).readTimeout(10, TimeUnit.SECONDS).build()
        request = Request.Builder().url("https://orbit.local:$port/api/v1/ws").header("Host","$host:$port").build()
    }
}
