const { spawn } = require('child_process');
const path = require('path');

// Compile main typescript files initially
console.log('Compiling main process...');
const tsc = spawn('npx', ['tsc', '-p', 'tsconfig.main.json'], { shell: true, stdio: 'inherit' });

tsc.on('close', (code) => {
  if (code !== 0) {
    console.error(`Compilation failed with code ${code}`);
    process.exit(1);
  }

  console.log('Starting compilation watch and Vite development server...');

  // Start tsc compilation watch
  const tscWatch = spawn('npx', ['tsc', '-p', 'tsconfig.main.json', '--watch'], { shell: true });
  tscWatch.stdout.on('data', (data) => console.log(`[TSC] ${data.toString().trim()}`));

  let electronStarted = false;
  // Start Vite server
  const vite = spawn('npx', ['vite'], { shell: true });
  vite.stdout.on('data', (data) => {
    const output = data.toString().trim();
    console.log(`[Vite] ${output}`);

    // Strip ANSI escape codes to handle styled terminal output
    const cleanOutput = output.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '');

    // Once Vite starts, launch Electron
    if (!electronStarted && (cleanOutput.includes('Local:') || cleanOutput.includes('localhost:5173') || cleanOutput.includes('127.0.0.1:5173'))) {
      electronStarted = true;
      console.log('Launching Electron...');
      const electron = spawn('npx', ['electron', '.'], {
        shell: true,
        stdio: 'inherit',
        env: { ...process.env, NODE_ENV: 'development' },
      });

      electron.on('close', () => {
        console.log('Electron closed. Cleaning up dev servers...');
        tscWatch.kill();
        vite.kill();
        process.exit(0);
      });
    }
  });

  vite.stderr.on('data', (data) => console.error(`[Vite Error] ${data.toString()}`));
});
