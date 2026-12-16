import { createChatServer } from "./src/server";

const PORT = Number(process.env.PORT ?? 4000);
const { httpServer } = createChatServer();

httpServer.listen(PORT, () => {
    console.log(`Relay-Chat running on http://localhost:${PORT}`);
});