#!/usr/bin/env node
/**
 * One-time script to log in with your Telegram user account and get a session string.
 * Use this string as TELEGRAM_SESSION in .env to fetch channel posts (up to 1000 with views).
 *
 * Prerequisites:
 * 1. Get API_ID and API_HASH from https://my.telegram.org/apps
 * 2. Create an app there and copy the api_id and api_hash
 *
 * Run from project root:
 *   TELEGRAM_API_ID=12345 TELEGRAM_API_HASH=abc123 node scripts/get-telegram-session.mjs
 * Or run and enter them when prompted (create .env with TELEGRAM_API_ID and TELEGRAM_API_HASH first).
 */

import { createInterface } from 'readline';
import { config } from 'dotenv';
import { pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '..', '.env') });

function ask(rl, question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });

  let apiId = process.env.TELEGRAM_API_ID;
  let apiHash = process.env.TELEGRAM_API_HASH;

  if (!apiId) apiId = await ask(rl, 'Enter your API_ID (from https://my.telegram.org/apps): ');
  if (!apiHash) apiHash = await ask(rl, 'Enter your API_HASH: ');

  if (!apiId || !apiHash) {
    console.error('API_ID and API_HASH are required.');
    rl.close();
    process.exit(1);
  }

  const { TelegramClient } = await import('telegram');
  const { StringSession } = await import('telegram/sessions/index.js');

  const client = new TelegramClient(
    new StringSession(''),
    parseInt(apiId, 10),
    apiHash,
    { connectionRetries: 5 },
  );

  await client.connect();

  await client.start({
    phoneNumber: async () => await ask(rl, 'Enter your phone number (e.g. +1234567890): '),
    phoneCode: async () => await ask(rl, 'Enter the code you received in Telegram: '),
    password: async () => await ask(rl, 'Enter your 2FA password (or press Enter if none): '),
    onError: (err) => console.error('Auth error:', err),
  });

  const sessionString = client.session.save();
  await client.disconnect();
  rl.close();

  console.log('\n--- Add this to your .env as TELEGRAM_SESSION ---\n');
  console.log('TELEGRAM_SESSION=' + sessionString);
  console.log('\n--- End ---\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
