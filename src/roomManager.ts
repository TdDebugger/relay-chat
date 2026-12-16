export interface ChatMessage {
    id: string;
    room: string;
    sender: string;
    text: string;
    timestamp: string;
}

interface ActiveUser {
    socketId: string;
    username: string;
    room: string;
}

export class RoomManager {
    private users = new Map<string, ActiveUser>();
    private history = new Map<string, ChatMessage[]>();
    private maxHistory: number;

    constructor(maxHistory = 50) {
        this.maxHistory = maxHistory;
    }

    join(socketId: string, username: string, room: string): {
        previousRoom: string | null;
        roomUsers: string[];
        messages: ChatMessage[];
    } {
        const existing = this.users.get(socketId);
        const previousRoom = existing && existing.room !== room ? existing.room : null;

        this.users.set(socketId, { socketId, username, room });

        if (!this.history.has(room)) {
            this.history.set(room, []);
        }

        return {
            previousRoom,
            roomUsers: this.getUsersInRoom(room),
            messages: this.history.get(room) ?? [],
        };
    }

    leave(socketId: string): ActiveUser | null {
        const user = this.users.get(socketId) ?? null;
        if (user) {
            this.users.delete(socketId);
        }
        return user;
    }

    getUser(socketId: string): ActiveUser | null {
        return this.users.get(socketId) ?? null;
    }

    getUsersInRoom(room: string): string[] {
        const names: string[] = [];
        for (const user of this.users.values()) {
            if (user.room === room) {
                names.push(user.username);
            }
        }
        return names;
    }

    addMessage(room: string, sender: string, text: string): ChatMessage {
        const msg: ChatMessage = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            room,
            sender,
            text,
            timestamp: new Date().toISOString(),
        };

        const list = this.history.get(room) ?? [];
        list.push(msg);
        if (list.length > this.maxHistory) {
            list.shift();
        }
        this.history.set(room, list);
        return msg;
    }
}