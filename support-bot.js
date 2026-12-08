require('dotenv').config();

const TelegramBot = require('node-telegram-bot-api');

const TOKEN = process.env.SUPPORT_BOT_TOKEN;
const ADMIN_ID = '8638513243';

if (!TOKEN) {
  console.error('SUPPORT_BOT_TOKEN is missing from .env');
  process.exit(1);
}

const bot = new TelegramBot(TOKEN, { polling: true });
const waitingForMessage = new Set();

function isAdmin(msg) {
  return String(msg.from?.id) === ADMIN_ID;
}

function commandOf(text) {
  return text.trim().split(/\s+/)[0]
    .split('@')[0].toLowerCase();
}

function userName(msg) {
  const name = [msg.from?.first_name, msg.from?.last_name]
    .filter(Boolean).join(' ');
  return name || 'Unknown user';
}

async function sendToAdmin(msg, messageText) {
  const details =
    `📩 SUPPORT MESSAGE\n\n` +
    `👤 Name: ${userName(msg)}\n` +
    `🆔 User ID: ${msg.from.id}\n` +
    `🔗 Username: ${msg.from.username ? '@' + msg.from.username : 'None'}\n\n` +
    `💬 Message:\n${messageText}`;

  await bot.sendMessage(ADMIN_ID, details);
}

// Welcome / help
bot.on('message', async (msg) => {
  if (!msg.text || !msg.from) return;

  const text = msg.text.trim();
  const command = commandOf(text);
  const admin = isAdmin(msg);

  try {
    if (command === '/start') {
      waitingForMessage.delete(msg.from.id);

      if (admin) {
        return bot.sendMessage(
          msg.chat.id,
          '👑 Support Admin Panel\n\n' +
          'Use /adminhelp to see admin commands.'
        );
      }

      return bot.sendMessage(
        msg.chat.id,
        '👋 Welcome to COLD FX 26 Support!\n\n' +
        'Use /message to send a message to the admin.\n' +
        'Use /faq for frequently asked questions.\n' +
        'Use /contact for the support contact.\n' +
        'Use /id to see your Telegram ID.\n' +
        'Use /help to see all commands.'
      );
    }

    if (command === '/help') {
      return bot.sendMessage(
        msg.chat.id,
        '📚 SUPPORT COMMANDS\n\n' +
        '/message - Send a message to support\n' +
        '/cancel - Cancel your current message\n' +
        '/faq - Frequently asked questions\n' +
        '/contact - Support contact\n' +
        '/id - Show your Telegram ID\n' +
        '/start - Start the support bot'
      );
    }

    if (command === '/id') {
      return bot.sendMessage(
        msg.chat.id,
        `🆔 Your Telegram ID: ${msg.from.id}`
      );
    }

    if (command === '/contact') {
      return bot.sendMessage(
        msg.chat.id,
        '🎧 COLD FX 26 Support\n\n' +
        'Telegram: @COLDFX26\n' +
        'Support bot: @Coldbooking_bot'
      );
    }

    if (command === '/faq') {
      return bot.sendMessage(
        msg.chat.id,
        '❓ FREQUENTLY ASKED QUESTIONS\n\n' +
        '• To contact support, use /message.\n' +
        '• To cancel a message, use /cancel.\n' +
        '• To check your Telegram ID, use /id.\n' +
        '• Support replies will arrive here in this bot.\n\n' +
        'If you need help, send a message to the admin.'
      );
    }

    if (command === '/cancel') {
      waitingForMessage.delete(msg.from.id);
      return bot.sendMessage(
        msg.chat.id,
        '❌ Your current message has been cancelled.'
      );
    }

    // Admin-only commands
    if (command === '/adminhelp') {
      if (!admin) return;

      return bot.sendMessage(
        msg.chat.id,
        '👑 ADMIN COMMANDS\n\n' +
        '/reply USER_ID message - Reply to a customer\n' +
        '/ping - Check if support bot is online\n\n' +
        'Example:\n' +
        '/reply 123456789 Hello, how can we help?\n\n' +
        'Replace 123456789 with the customer’s actual numeric Telegram ID.'
      );
    }

    if (command === '/ping') {
      if (!admin) return;

      return bot.sendMessage(
        msg.chat.id,
        '✅ Support bot is online.'
      );
    }

    if (command === '/reply') {
      if (!admin) {
        return bot.sendMessage(
          msg.chat.id,
          '⛔ This command is only available to the support admin.'
        );
      }

      const match = text.match(
        /^\/reply(?:@\w+)?\s+(\d+)\s+([\s\S]+)$/i
      );

      if (!match) {
        return bot.sendMessage(
          msg.chat.id,
          '⚠️ Correct format:\n' +
          '/reply USER_ID Your message\n\n' +
          'Example:\n' +
          '/reply 123456789 Hello, we received your message.'
        );
      }

      const targetId = match[1];
      const replyText = match[2].trim();

      if (!replyText) {
        return bot.sendMessage(msg.chat.id, 'Please include a reply message.');
      }

      try {
        await bot.sendMessage(
          targetId,
          '📩 Reply from COLD FX 26 Support:\n\n' + replyText
        );

        return bot.sendMessage(
          msg.chat.id,
          `✅ Reply sent to user ${targetId}.`
        );
      } catch (error) {
        console.error('Reply failed:', error.message);

        return bot.sendMessage(
          msg.chat.id,
          '❌ Could not send the reply.\n\n' +
          'Check that the user has opened this support bot and pressed Start, ' +
          'and that the Telegram ID is correct.'
        );
      }
    }

    // User starts sending a support message
    if (command === '/message') {
      if (admin) {
        return bot.sendMessage(
          msg.chat.id,
          'You are the admin. Use /reply USER_ID message to reply to customers.'
        );
      }

      const messageText = text.replace(/^\/message(?:@\w+)?/i, '').trim();

      if (messageText) {
        await sendToAdmin(msg, messageText);

        return bot.sendMessage(
          msg.chat.id,
          '✅ Your message has been sent to support.'
        );
      }

      waitingForMessage.add(msg.from.id);

      return bot.sendMessage(
        msg.chat.id,
        '✍️ Please send your message to support now.\n\n' +
        'Use /cancel if you want to stop.'
      );
    }

    // Forward the next message from a user who used /message
    if (!admin && waitingForMessage.has(msg.from.id)) {
      waitingForMessage.delete(msg.from.id);

      await sendToAdmin(msg, text);

      return bot.sendMessage(
        msg.chat.id,
        '✅ Your message has been sent to support.'
      );
    }

  } catch (error) {
    console.error('Support bot error:', error.message);

    if (!admin) {
      bot.sendMessage(
        msg.chat.id,
        '⚠️ Something went wrong. Please try again later.'
      ).catch(() => {});
    }
  }
});

bot.on('polling_error', (error) => {
  console.error('Support bot polling error:', error.message);
});

console.log('COLD FX 26 Support Bot is running.');
