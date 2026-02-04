<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

NestJS service that connects to a Telegram bot and exposes REST APIs for channel info and posting. No database required.

### Environment

- **BOT_TOKEN** (required): Telegram bot token from [@BotFather](https://t.me/BotFather).
- **TELEGRAM_API_ID**, **TELEGRAM_API_HASH**, **TELEGRAM_SESSION** (optional): For fetching up to 1000 channel posts with views via GramJS (user session from [my.telegram.org](https://my.telegram.org)). See [How to get TELEGRAM_SESSION](#how-to-get-telegram_session) below.

### API

- **GET /channel/:username**  
  Returns channel info and up to 1000 posts (with views when GramJS is set). The bot does **not** need to be admin or even in the channel if you use a GramJS user session (TELEGRAM_SESSION); otherwise the bot must be in the channel (any role).  
  - Success: `{ ok: true, channelName, description, membersCount, posts[], postsNote? }`.  
  - Error: `{ ok: false, error: "..." }`.

- **GET /channel/:username/message/:messageId**  
  Returns a single message from the channel by ID. Requires TELEGRAM_SESSION (GramJS).  
  - Success: `{ ok: true, messageId, channelUsername, date, text?, views? }`.  
  - Error: `{ ok: false, error: "..." }` (e.g. message not found, GramJS not configured).

- **POST /channel/:username/post**  
  Body: `{ "message": "text to post" }`.  
  Posts the message to the channel (bot must be in the channel with permission to post, typically as admin). Returns `{ ok: true, messageId }` or `{ ok: false, error }`.

### Swagger

After starting the app, open **http://localhost:3000/api** to test the API with the interactive Swagger UI.

### How to get TELEGRAM_SESSION

To fetch up to 1000 channel posts with view counts, the app can use a **user** session (not the bot). You only need to do this once.

1. **Get API_ID and API_HASH**
   - Go to [https://my.telegram.org](https://my.telegram.org) and log in with your phone number.
   - Open “API development tools”, create an app if needed, and copy **api_id** and **api_hash**.

2. **Generate a session string**
   - From the project root, run:
     ```bash
     TELEGRAM_API_ID=your_api_id TELEGRAM_API_HASH=your_api_hash npm run get-session
     ```
     Or put `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` in your `.env` and run:
     ```bash
     npm run get-session
     ```
   - Enter your **phone number** (with country code, e.g. `+1234567890`) when prompted.
   - Enter the **code** Telegram sends you (in the app or by SMS).
   - If you have 2FA, enter your **password**; otherwise press Enter.
   - The script prints a long string. Copy it.

3. **Add to .env**
   - Add (or update) in your `.env`:
     ```
     TELEGRAM_SESSION=<paste the string here>
     ```

4. **Important**
   - Use a **user** account that has **joined** the channels you want to fetch posts from (the bot only needs to be admin for posting and channel info; the user session is used to read message history).
   - Keep `TELEGRAM_SESSION` secret; it gives full access to that Telegram account.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
