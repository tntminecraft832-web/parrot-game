const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('createRoom', (cb) => {
        const code = Math.random().toString(36).substring(2, 8).toUpperCase();
        const room = { players: {}, fruits: [] };
        
        // ساخت ۵ میوه تصادفی
        for (let i = 0; i < 5; i++) {
            room.fruits.push({ id: i, x: 100 + Math.random() * (800 - 200), y: 100 + Math.random() * (400 - 100) });
        }

        rooms.set(code, room);
        socket.join(code);
        socket.roomCode = code;
        room.players[socket.id] = { x: 400, y: 300, score: 0, boost: 0, vx: 0, isFlying: false };
        
        cb({ success: true, roomCode: code, state: room });
    });

    socket.on('joinRoom', (code, cb) => {
        const room = rooms.get(code.toUpperCase());
        if (room) {
            socket.join(code.toUpperCase());
            socket.roomCode = code.toUpperCase();
            room.players[socket.id] = { x: 400, y: 300, score: 0, boost: 0, vx: 0, isFlying: false };
            cb({ success: true, state: room });
        } else {
            cb({ success: false, message: 'سرور پیدا نشد!' });
        }
    });

    socket.on('move', (data) => {
        const room = rooms.get(socket.roomCode);
        if (room && room.players[socket.id]) {
            room.players[socket.id].x = data.x;
            room.players[socket.id].y = data.y;
            room.players[socket.id].vx = data.vx;
            room.players[socket.id].isFlying = data.isFlying;
            socket.to(socket.roomCode).emit('playerMoved', { id: socket.id, x: data.x, y: data.y, vx: data.vx, isFlying: data.isFlying });
        }
    });

    socket.on('peckFruit', (fruitId) => {
        const room = rooms.get(socket.roomCode);
        if (room) {
            const idx = room.fruits.findIndex(f => f.id === fruitId);
            if (idx !== -1) {
                room.fruits.splice(idx, 1);
                const player = room.players[socket.id];
                if (player) {
                    player.boost = Date.now() + 50000; // 50 ثانیه
                    player.score += 10;
                }
                io.to(socket.roomCode).emit('stateUpdate', room);
            }
        }
    });

    socket.on('sing', () => {
        if (socket.roomCode) socket.to(socket.roomCode).emit('someoneSang', socket.id);
    });

    socket.on('disconnect', () => {
        if (socket.roomCode && rooms.has(socket.roomCode)) {
            const room = rooms.get(socket.roomCode);
            delete room.players[socket.id];
            if (Object.keys(room.players).length === 0) rooms.delete(socket.roomCode);
            else io.to(socket.roomCode).emit('playerLeft', socket.id);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log('Server running on port ' + PORT));
