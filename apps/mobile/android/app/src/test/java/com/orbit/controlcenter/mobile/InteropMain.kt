package com.orbit.controlcenter.mobile

import java.net.InetAddress
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters

// JVM-only fixture. The Node harness owns this ephemeral loopback server and public challenge.
fun main() {
    val lines = System.`in`.bufferedReader()
    val key = Ed25519PrivateKeyParameters(random)
    println(Proof.publicKey(key))
    val identity = lines.readLine()
    val host = lines.readLine()
    check(Proof.verify(identity,host,lines.readLine()))
    println(Proof.sign(key,lines.readLine()))
    val port = lines.readLine().toInt()
    val origin = Origin("192.168.0.1",port,lines.readLine(),lines.readLine())
    // Only change routing to the harness. The TLS trust manager, pin and verifier remain active.
    val client = origin.client.newBuilder().dns(object: okhttp3.Dns {
        override fun lookup(hostname: String) = listOf(InetAddress.getByName("127.0.0.1"))
    }).build()
    val read = origin.request.newBuilder().url("https://orbit.local:$port/api/v1/health")
        .header("Host","127.0.0.1:$port").build()
    client.newCall(read).execute().use { check(it.code==200) }
    println("verified")
    client.connectionPool.evictAll()
    client.dispatcher.executorService.shutdown()
}
