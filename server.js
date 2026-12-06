const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();

io.on('connection', (socket) => {
    console.log('یک طوطی وصل شد:', socket.id);

    socket.on('createRoom', (callback) => {
        const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
        rooms.set(roomCode, {
            players: {},
            fruits: generateFruits()
        });
        socket.join(roomCode);
        socket.roomCode = roomCode;
        rooms.get(roomCode).players[socket.id] = {
            x: 400, y: 300, speed: 1, boost: 0, score: 0, singing: false
        };
        callback({ success: true, roomCode: roomCode, state: rooms.get(roomCode) });
    });

    socket.on('joinRoom', (roomCode, callback) => {
        const room = rooms.get(roomCode.toUpperCase());
        if (room) {
            socket.join(roomCode.toUpperCase());
            socket.roomCode = roomCode.toUpperCase();
            room.players[socket.id] = {
                x: 400, y: 300, speed: 1, boost: 0, score: 0, singing: false
            };
            io.to(roomCode.toUpperCase()).emit('playerJoined', room.players);
            callback({ success: true, state: room });
        } else {
            callback({ success: false, message: 'سروری با این کد پیدا نشد!' });
        }
    });

    socket.on('move', (data) => {
        const room = rooms.get(socket.roomCode);
        if (room && room.players[socket.id]) {
            const player = room.players[socket.id];
            player.x = data.x;
            player.y = data.y;
            socket.to(socket.roomCode).emit('playerMoved', { id: socket.id, x: player.x, y: player.y });
        }
    });

    socket.on('peckFruit', (fruitId) => {
        const room = rooms.get(socket.roomCode);
        if (room) {
            const fruitIndex = room.fruits.findIndex(f => f.id === fruitId);
            if (fruitIndex !== -1) {
                room.fruits.splice(fruitIndex, 1);
                const player = room.players[socket.id];
                if (player) {
                    player.boost = Date.now() + 50000;
                    player.score += 10;
                }
                io.to(socket.roomCode).emit('stateUpdate', room);
            }
        }
    });

    socket.on('disconnect', () => {
        if (socket.roomCode && rooms.has(socket.roomCode)) {
            const room = rooms.get(socket.roomCode);
            delete room.players[socket.id];
            if (Object.keys(room.players).length === 0) {
                rooms.delete(socket.roomCode);
            } else {
                io.to(socket.roomCode).emit('playerLeft', socket.id);
            }
        }
    });
});

function generateFruits() {
    const fruits = [];
    for (let i = 0; i < 5; i++) {
        fruits.push({ id: i, x: 200 + Math.random() * 600, y: 100 + Math.random() * 200 });
    }
    return fruits;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`سرور طوطی روی پورت ${PORT} بالا اومد`);
});
