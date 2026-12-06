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
    // ۱. ساخت سرور
    socket.on('createRoom', (cb) => {
        const code = Math.random().toString(36).substring(2, 8).toUpperCase();
        const room = { players: {}, fruits: [], messages: [] };
        
        for (let i = 0; i < 5; i++) {
            room.fruits.push({ id: i, x: 100 + Math.random() * 400, y: 100 + Math.random() * 200 });
        }
        
        rooms.set(code, room);
        socket.join(code);
        socket.roomCode = code;
        
        // مقداردهی اولیه کامل با تمام فیلدها
        room.players[socket.id] = { x: 200, y: 300, score: 0, boost: 0, vx: 0, isFlying: false, facing: 1 };
        
        cb({ success: true, roomCode: code, state: room });
    });

    // ۲. ورود به سرور
    socket.on('joinRoom', (code, cb) => {
        const room = rooms.get(code.toUpperCase());
        if (room) {
            socket.join(code.toUpperCase());
            socket.roomCode = code.toUpperCase();
            
            room.players[socket.id] = { x: 200, y: 300, score: 0, boost: 0, vx: 0, isFlying: false, facing: 1 };
            
            // به بقیه اطلاع بده
            socket.to(socket.roomCode).emit('playerJoined', room.players);
            
            // وضعیت کامل رو به بازیکن جدید بده (شامل بقیه بازیکنان)
            cb({ success: true, state: room });
        } else {
            cb({ success: false, message: 'سرور پیدا نشد!' });
        }
    });

    // ۳. حرکت
    socket.on('move', (data) => {
        const room = rooms.get(socket.roomCode);
        if (room && room.players[socket.id]) {
            // به‌روزرسانی تمام فیلدها
            room.players[socket.id].x = data.x;
            room.players[socket.id].y = data.y;
            room.players[socket.id].vx = data.vx;
            room.players[socket.id].isFlying = data.isFlying;
            room.players[socket.id].facing = data.facing;
            
            // ارسال به بقیه
            socket.to(socket.roomCode).emit('playerMoved', { id: socket.id, ...data });
        }
    });

    // ۴. نوک زدن به میوه
    socket.on('peckFruit', (fruitId) => {
        const room = rooms.get(socket.roomCode);
        if (room) {
            const idx = room.fruits.findIndex(f => f.id === fruitId);
            if (idx !== -1) {
                room.fruits.splice(idx, 1);
                const p = room.players[socket.id];
                if (p) { p.boost = Date.now() + 50000; p.score += 10; }
                io.to(socket.roomCode).emit('stateUpdate', room);
            }
        }
    });

    // ۵. چت
    socket.on('chat', (msg) => {
        const room = rooms.get(socket.roomCode);
        if (room && msg.trim()) {
            const chatMsg = { id: socket.id, text: msg.substring(0, 100) };
            room.messages.push(chatMsg);
            if (room.messages.length > 20) room.messages.shift();
            io.to(socket.roomCode).emit('chatMessage', chatMsg);
        }
    });

    // ۶. قطع اتصال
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
