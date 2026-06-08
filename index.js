import { createServer } from 'http'
import { Server } from 'socket.io'

const httpServer = createServer((req, res) => {
  res.writeHead(200, {'Content-Type': 'text/plain'})
  res.end('Chaos Party Server OK')
})

const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET','POST'] }
})

const rooms = {}

io.on('connection', (socket) => {
  console.log('Connected:', socket.id)

  socket.on('createRoom', ({ roomCode, player, map }) => {
    rooms[roomCode] = {
      hostId: socket.id,
      players: [{ ...player, id: socket.id, tileId: 0, points: 100, cards: [], frozen: false }],
      selectedMap: map || 'newYork',
    }
    socket.join(roomCode)
    socket.emit('roomJoined', { roomCode, players: rooms[roomCode].players, isHost: true })
    console.log(`Room ${roomCode} created`)
  })

  socket.on('joinRoom', ({ roomCode, player }) => {
    const room = rooms[roomCode]
    if (!room) { socket.emit('roomError', 'Salle introuvable'); return }
    if (room.players.length >= 10) { socket.emit('roomError', 'Salle pleine'); return }
    room.players.push({ ...player, id: socket.id, tileId: 0, points: 100, cards: [], frozen: false })
    socket.join(roomCode)
    io.to(roomCode).emit('playersUpdate', room.players)
    socket.emit('roomJoined', { roomCode, players: room.players, isHost: false, map: room.selectedMap })
    console.log(`${player.name} joined ${roomCode}`)
  })

  socket.on('selectMap', ({ roomCode, map }) => {
    if (rooms[roomCode]) {
      rooms[roomCode].selectedMap = map
      io.to(roomCode).emit('mapSelected', map)
    }
  })

  socket.on('startGame', ({ roomCode }) => {
    const room = rooms[roomCode]
    if (!room || socket.id !== room.hostId) return
    io.to(roomCode).emit('gameStarted', { players: room.players, map: room.selectedMap })
  })

  socket.on('diceRolled', ({ roomCode, playerIndex, result }) => {
    socket.to(roomCode).emit('diceResult', { playerIndex, result })
  })

  socket.on('playerMoved', ({ roomCode, playerIndex, tileId }) => {
    if (rooms[roomCode]?.players[playerIndex])
      rooms[roomCode].players[playerIndex].tileId = tileId
    socket.to(roomCode).emit('playerUpdate', { playerIndex, tileId })
  })

  socket.on('pointsUpdate', ({ roomCode, playerIndex, points }) => {
    if (rooms[roomCode]?.players[playerIndex])
      rooms[roomCode].players[playerIndex].points = points
    socket.to(roomCode).emit('pointsUpdate', { playerIndex, points })
  })

  socket.on('pathChosen', ({ roomCode, playerIndex, tileId }) => {
    socket.to(roomCode).emit('pathChosen', { playerIndex, tileId })
  })

  socket.on('turnEnd', ({ roomCode, nextPlayerIndex }) => {
    socket.to(roomCode).emit('turnStart', { nextPlayerIndex })
  })

  socket.on('minigameStart', ({ roomCode, gameId }) => {
    io.to(roomCode).emit('minigameStart', { gameId })
  })

  socket.on('minigameResult', ({ roomCode, scores }) => {
    io.to(roomCode).emit('minigameResult', { scores })
  })

  socket.on('disconnect', () => {
    Object.entries(rooms).forEach(([code, room]) => {
      room.players = room.players.filter(p => p.id !== socket.id)
      if (!room.players.length) delete rooms[code]
      else io.to(code).emit('playersUpdate', room.players)
    })
    console.log('Disconnected:', socket.id)
  })
})

const PORT = process.env.PORT || 3001
httpServer.listen(PORT, () => console.log(`Server on port ${PORT}`))
