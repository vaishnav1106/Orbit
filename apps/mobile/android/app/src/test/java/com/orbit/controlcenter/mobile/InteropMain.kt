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
    // The harness supplies the production SDK. All challenge operations stay in this JVM.
    val request = origin.request.newBuilder().header("Host","127.0.0.1:$port").build()
    val socket = client.newWebSocket(request, object : okhttp3.WebSocketListener() {
        override fun onOpen(webSocket: okhttp3.WebSocket, response: okhttp3.Response) = println("open")
        override fun onMessage(webSocket: okhttp3.WebSocket, text: String) = println("message $text")
        override fun onClosing(webSocket: okhttp3.WebSocket, code: Int, reason: String) = println("closed")
        override fun onFailure(webSocket: okhttp3.WebSocket, t: Throwable, response: okhttp3.Response?) = println("closed")
    })
    for (line in lines.lineSequence()) {
        when {
            line.startsWith("verify ") -> {
                val sig = line.substringAfter(' ').substringBefore(' ')
                check(Proof.verify(identity,line.substringAfter("verify $sig "),sig))
                println("valid")
            }
            line.startsWith("sign ") -> println("proof " + Proof.sign(key,line.substringAfter(' ')))
            line.startsWith("send ") -> check(socket.send(line.substringAfter(' ')))
            else -> error("Unexpected test command")
        }
    }
    socket.cancel()
    client.connectionPool.evictAll()
    client.dispatcher.executorService.shutdown()
}
