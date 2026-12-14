// Keep the test runner, its child processes and local previews on the same interpreter.
module.exports = process.platform === 'win32' ? 'python' : 'python3';
