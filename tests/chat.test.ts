import { AddressInfo } from "net";
import { io as Client, Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { createChatServer } from "../src/server";

function waitForEvent<T>(socket: Socket, event: string): Promise<T> {
    return new Promise((resolve) => {
        socket.once(event, (data: T) => resolve(data));
    });
}

describe("Relay-Chat WebSocket Server", () => {
    const activeSockets: Socket[] = [];
    let closeServer: (() => Promise<void>) | null = null;

    afterEach(async () => {
        for (const s of activeSockets) {
            if (s.connected) s.disconnect();
        }
        activeSockets.length = 0;
        if (closeServer) {
            await closeServer();
            closeServer = null;
        }
    });

    async function bootServer() {
        const { httpServer, io } = createChatServer();
        await new Promise<void>((resolve) => httpServer.listen(0, resolve));
        const port = (httpServer.address() as AddressInfo).port;
        const url = `http://localhost:${port}`;

        closeServer = () =>
            new Promise<void>((resolve) => {
                io.close();
                httpServer.close(() => resolve());
            });

        return url;
    }

    function connectClient(url: string): Socket {
        const client = Client(url, { transports: ["websocket"] });
        activeSockets.push(client);
        return client;
    }

    it("tracks online room presence, broadcasts messages, and replays history", async () => {
        const url = await bootServer();
        const alice = connectClient(url);
        const bob = connectClient(url);

        await Promise.all([waitForEvent(alice, "connect"), waitForEvent(bob, "connect")]);

        const aliceUsersPromise = waitForEvent<{ room: string; users: string[] }>(alice, "room_users");
        alice.emit("join_room", { username: "Alice", room: "general" });
        const firstPresence = await aliceUsersPromise;
        expect(firstPresence.users).toEqual(["Alice"]);

        const bobHistoryPromise = waitForEvent<{ room: string; messages: unknown[] }>(bob, "room_history");
        const updatedPresencePromise = waitForEvent<{ room: string; users: string[] }>(alice, "room_users");
        bob.emit("join_room", { username: "Bob", room: "general" });

        await bobHistoryPromise;
        const secondPresence = await updatedPresencePromise;
        expect(secondPresence.users).toEqual(["Alice", "Bob"]);

        const bobMsgPromise = waitForEvent<{ sender: string; text: string }>(bob, "receive_message");
        alice.emit("send_message", { text: "Shipped all 5 repos!" });
        const received = await bobMsgPromise;
        expect(received.sender).toBe("Alice");
        expect(received.text).toBe("Shipped all 5 repos!");

        // Late joiner receives persisted room history
        const charlie = connectClient(url);
        await waitForEvent(charlie, "connect");
        const charlieHistoryPromise = waitForEvent<{ messages: Array<{ text: string }> }>(
            charlie,
            "room_history"
        );
        charlie.emit("join_room", { username: "Charlie", room: "general" });
        const replayed = await charlieHistoryPromise;
        expect(replayed.messages).toHaveLength(1);
        expect(replayed.messages[0].text).toBe("Shipped all 5 repos!");
    });

    it("isolates rooms and emits typing indicators only to peers in the same room", async () => {
        const url = await bootServer();
        const alice = connectClient(url);
        const bob = connectClient(url);
        const outsider = connectClient(url);

        await Promise.all([
            waitForEvent(alice, "connect"),
            waitForEvent(bob, "connect"),
            waitForEvent(outsider, "connect"),
        ]);

        alice.emit("join_room", { username: "Alice", room: "dsa" });
        bob.emit("join_room", { username: "Bob", room: "dsa" });
        outsider.emit("join_room", { username: "Eve", room: "random" });

        await Promise.all([
            waitForEvent(alice, "room_history"),
            waitForEvent(bob, "room_history"),
            waitForEvent(outsider, "room_history"),
        ]);

        let outsiderReceived = false;
        outsider.on("receive_message", () => {
            outsiderReceived = true;
        });

        const typingPromise = waitForEvent<{ username: string; isTyping: boolean }>(bob, "user_typing");
        alice.emit("typing", { isTyping: true });
        const typingPayload = await typingPromise;
        expect(typingPayload).toEqual({ username: "Alice", isTyping: true });

        const roomMsgPromise = waitForEvent<{ text: string }>(bob, "receive_message");
        alice.emit("send_message", { text: "Binary search trees" });
        await roomMsgPromise;

        expect(outsiderReceived).toBe(false);
    });
});