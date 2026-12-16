import express from "express";
import http from "http";
import path from "path";
import { Server } from "socket.io";
import { RoomManager } from "./roomManager";

export function createChatServer() {
    const app = express();
    const httpServer = http.createServer(app);
    const io = new Server(httpServer, {
        cors: { origin: "*" },
    });
    const rooms = new RoomManager(50);

    app.use(express.static(path.join(process.cwd(), "public")));

    app.get("/health", (_req, res) => {
        res.json({ status: "ok" });
    });

    io.on("connection", (socket) => {
        socket.on("join_room", (payload: { username?: string; room?: string }) => {
            const username = (payload?.username ?? "Guest").trim().slice(0, 24) || "Guest";
            const room = (payload?.room ?? "general").trim().toLowerCase().slice(0, 24) || "general";

            const current = rooms.getUser(socket.id);
            if (current && current.room !== room) {
                socket.leave(current.room);
            }

            socket.join(room);
            const { previousRoom, roomUsers, messages } = rooms.join(socket.id, username, room);

            if (previousRoom) {
                io.to(previousRoom).emit("room_users", {
                    room: previousRoom,
                    users: rooms.getUsersInRoom(previousRoom),
                });
            }

            socket.emit("room_history", { room, messages });
            io.to(room).emit("room_users", { room, users: roomUsers });
            io.to(room).emit("system_notice", `${username} joined #${room}`);
        });

        socket.on("send_message", (payload: { text?: string }) => {
            const user = rooms.getUser(socket.id);
            const text = (payload?.text ?? "").trim();
            if (!user || !text) return;

            const message = rooms.addMessage(user.room, user.username, text.slice(0, 1000));
            io.to(user.room).emit("receive_message", message);
        });

        socket.on("typing", (payload: { isTyping?: boolean }) => {
            const user = rooms.getUser(socket.id);
            if (!user) return;
            socket.to(user.room).emit("user_typing", {
                username: user.username,
                isTyping: Boolean(payload?.isTyping),
            });
        });

        socket.on("disconnect", () => {
            const departed = rooms.leave(socket.id);
            if (departed) {
                io.to(departed.room).emit("room_users", {
                    room: departed.room,
                    users: rooms.getUsersInRoom(departed.room),
                });
                io.to(departed.room).emit("system_notice", `${departed.username} left #${departed.room}`);
            }
        });
    });

    return { app, httpServer, io, rooms };
}