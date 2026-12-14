const CODE = '0029Vb9eHWbDTkKCl8DSlB3A'
let channel
module.exports = sock => {
  const send = sock.sendMessage.bind(sock)
  sock.sendMessage = async (jid, content, options) => {
    if ((content.text || content.image || content.video) && !content.edit) {
      try {
        channel = channel || (await sock.newsletterMetadata('invite', CODE)).id
        content = { ...content, contextInfo: {
          ...content.contextInfo,
          mentionedJid: content.mentions,
          isForwarded: true,
          forwardingScore: 1,
          forwardedNewsletterMessageInfo: {
            newsletterJid: channel,
            newsletterName: 'LIL SCOTT MD',
            serverMessageId: 1
          }
        } }
      } catch (e) { console.log('Channel button:', e.message) }
    }
    return send(jid, content, options)
  }
}
