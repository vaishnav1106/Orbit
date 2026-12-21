package com.orbit.controlcenter.mobile

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.json.JSONObject

// Android Keystore keeps the wrapping key non-exportable. Ed25519 signing stays native.
internal class Vault(private val context: Context) {
    private val alias = "orbit-v1"
    private fun file(name: String) = AtomicFile(File(context.noBackupFilesDir, name))
    // Older Android versions may restore the last committed record from a .bak file on open.
    private fun AtomicFile.hasRecord() = baseFile.exists() || File(baseFile.path + ".bak").exists()
    private fun key(): SecretKey {
        val keys = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (keys.containsAlias(alias)) return keys.getKey(alias,null) as SecretKey
        require(!file("identity").hasRecord() && !file("profile").hasRecord())
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setKeySize(256)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    private fun read(name: String): String? {
        val source = file(name)
        if (!source.hasRecord()) return null
        val bytes = source.readFully()
        require(bytes.size in 28..524320)
        return Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,bytes.copyOf(12)))
            updateAAD(name.toByteArray())
            String(doFinal(bytes,12,bytes.size-12),Charsets.UTF_8)
        }
    }
    private fun save(name: String, data: String) {
        val bytes = data.toByteArray()
        require(bytes.size <= 524288)
        val encrypted = Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.ENCRYPT_MODE,key())
            updateAAD(name.toByteArray())
            iv + doFinal(bytes)
        }
        val out = file(name)
        val stream = out.startWrite()
        try { stream.write(encrypted);out.finishWrite(stream) }
        catch (error: Exception) {out.failWrite(stream);throw error}
    }
    private fun identity(): JSONObject {
        read("identity")?.let { return JSONObject(it) }
        require(!file("profile").hasRecord())
        return JSONObject().put("id",UUID.randomUUID().toString()).put("created",System.currentTimeMillis())
            .put("seed",encode(Ed25519PrivateKeyParameters(random).encoded)).also { save("identity",it.toString()) }
    }
    private fun signingKey(data: JSONObject) = Ed25519PrivateKeyParameters(decode(data.getString("seed")),0)
    fun publicIdentity(): String {
        val data = identity()
        val pub = Proof.publicKey(signingKey(data))
        data.remove("seed")
        return data.put("key",pub).toString()
    }
    fun sign(text: String) = Proof.sign(signingKey(identity()),text)
    fun loadProfile() = read("profile")
    fun storeProfile(data: String) = save("profile",data)
    fun reset() {
        file("profile").delete()
        file("identity").delete()
        KeyStore.getInstance("AndroidKeyStore").apply { load(null);deleteEntry(alias) }
    }
}
