const { spawn } = require('child_process');
const path = require('path');

const child = spawn('node', ['server.js'], {
  cwd: __dirname,
  detached: true,
  stdio: 'inherit',
});

child.unref();
console.log(`Server started with PID: ${child.pid}`);
console.log(`Open http://localhost:${process.env.PORT || 5000} in your browser`);
