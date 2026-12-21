package com.orbit.controlcenter.mobile

import java.security.KeyFactory
import java.security.Signature
import java.security.KeyPairGenerator
import java.security.spec.X509EncodedKeySpec
import org.bouncycastle.crypto.params.Ed25519PrivateKeyParameters
import org.junit.Assert.*
import org.junit.Test

class OriginTest {
    @Test fun androidProofInteroperatesWithJcaSpkiAndRawEd25519() {
        val message = "[\"ORBIT Connect\",1,\"pair\",\"test\"]"
        val key = Ed25519PrivateKeyParameters(random)
        val publicKey = KeyFactory.getInstance("Ed25519").generatePublic(X509EncodedKeySpec(decode(Proof.publicKey(key))))
        val signature = Proof.sign(key,message)
        assertTrue(Signature.getInstance("Ed25519").run {
            initVerify(publicKey)
            update(message.toByteArray())
            verify(decode(signature))
        })
        val host = KeyPairGenerator.getInstance("Ed25519").generateKeyPair()
        val signed = Signature.getInstance("Ed25519").run {
            initSign(host.private)
            update(message.toByteArray())
            encode(sign())
        }
        assertTrue(Proof.verify(encode(host.public.encoded),message,signed))
        assertFalse(Proof.verify(encode(host.public.encoded),message+"!",signed))
    }
    @Test fun rejectsPublicAndLoopbackInput() {
        for (host in listOf("8.8.8.8","127.0.0.1","0.0.0.0","100.128.0.1")) {
            assertThrows(IllegalArgumentException::class.java) {
                Origin(host,47832,"A".repeat(500),"0".repeat(64))
            }
        }
    }
}
