const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { 
    cors: { origin: "*" },
    pingTimeout: 60000 
});

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();

io.on('connection', (socket) => {
    console.log('کاربر وصل شد:', socket.id);

    socket.on('createRoom', (callback) => {
        const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
        const newRoom = { 
            players: {}, 
            fruits: generateFruits() 
        };
        rooms.set(roomCode, newRoom);
        socket.join(roomCode);
        socket.roomCode = roomCode;
        
        newRoom.players[socket.id] = { x: 400, y: 300, boost: 0, score: 0, vx: 0, isFlying: false };
        
        console.log('اتاق ساخته شد:', roomCode);
        callback({ success: true, roomCode: roomCode, state: newRoom });
    });

    socket.on('joinRoom', (roomCode, callback) => {
        const code = roomCode.toUpperCase().trim();
        const room = rooms.get(code);
        
        if (room) {
            socket.join(code);
            socket.roomCode = code;
            room.players[socket.id] = { x: 400, y: 300, boost: 0, score: 0, vx: 0, isFlying: false };
            
            console.log('کاربر وارد اتاق شد:', code);
            
            // اطلاع به بقیه بازیکنان
            socket.to(code).emit('playerJoined', room.players);
            
            // ارسال وضعیت کامل به بازیکن جدید
            callback({ success: true, state: room });
        } else {
            console.log('اتاق پیدا نشد:', code);
            callback({ success: false, message: 'سروری با این کد پیدا نشد!' });
        }
    });

    socket.on('move', (data) => {
        const room = rooms.get(socket.roomCode);
        if (room && room.players[socket.id]) {
            const player = room.players[socket.id];
            player.x = data.x;
            player.y = data.y;
            player.vx = data.vx;
            player.isFlying = data.isFlying;
            
            socket.to(socket.roomCode).emit('playerMoved', { 
                id: socket.id, 
                x: data.x, 
                y: data.y, 
                vx: data.vx,
                isFlying: data.isFlying 
            });
        }
    });

    socket.on('sing', () => {
        const room = rooms.get(socket.roomCode);
        if (room) {
            socket.to(socket.roomCode).emit('someoneSang', socket.id);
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
    for (let i = 0; i < 8; i++) {
        fruits.push({ 
            id: i, 
            x: 100 + Math.random() * 600, 
            y: 100 + Math.random() * 300 
        });
    }
    return fruits;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`سرور طوطی روی پورت ${PORT} بالا اومد`);
});
