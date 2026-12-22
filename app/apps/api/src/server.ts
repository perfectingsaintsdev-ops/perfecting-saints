import { createApp } from './app.js';
import { config } from './config.js';
import { connectDb } from './db.js';

async function main() {
  try {
    await connectDb();
    console.log('MongoDB connected');
  } catch (e) {
    console.error('Could not connect to MongoDB:', (e as Error).message);
    console.error('The API will still start so you can see this message, but database routes will fail until MONGODB_URI is fixed.');
  }
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Perfecting Centre Church API listening on http://localhost:${config.port} (${config.env})`);
  });
}

void main();
