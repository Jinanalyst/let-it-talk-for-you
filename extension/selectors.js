// Every piece of Gmail DOM knowledge lives in this file.
// Gmail changes its markup now and then: when the lett. button stops appearing or the
// thread comes back empty, fix the selectors (and only the selectors) here.
(() => {
  const S = Object.freeze({
    // Bottom toolbar row of any compose window (inline reply, pop-out, new message).
    composeToolbar: 'tr.btC',
    // The cell that holds the blue Send button; the lett. button goes right after it.
    sendCell: 'td.gU.Up',
    // Editable message body inside a compose window.
    composeBody: 'div[contenteditable="true"][role="textbox"]',
    // Subject of the open conversation.
    threadSubject: 'h2.hP',
    // One expanded message in the open conversation.
    threadMessage: 'div.adn',
    // Sender element inside a message (has name= and email= attributes).
    messageSender: 'span.gD',
    // Body text of a message.
    messageBody: 'div.a3s',
    // Parts of a body that are quoted history or hidden "..." trimmed content.
    quotedParts: '.gmail_quote, .gmail_extra, blockquote, div.im, .adL > .adM',
  });

  const visible = (el) => !!el && el.getClientRects().length > 0;
  const clean = (t) => (t || '').replace(/​/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  // Text of a detached clone with line breaks kept (innerText needs layout, so walk it).
  const BLOCK = /^(DIV|P|LI|TR|H[1-6]|UL|OL|TABLE|BLOCKQUOTE|PRE)$/;
  function blockText(node) {
    let out = '';
    for (const n of node.childNodes) {
      if (n.nodeType === 3) out += n.nodeValue;
      else if (n.nodeName === 'BR') out += '\n';
      else if (n.nodeType === 1 && !/^(STYLE|SCRIPT)$/.test(n.nodeName)) {
        const inner = blockText(n);
        out += BLOCK.test(n.nodeName) ? `\n${inner}\n` : inner;
      }
    }
    return out;
  }

  // Toolbars of open compose windows that don't have a lett. button yet.
  function findNewComposeToolbars(marker) {
    return [...document.querySelectorAll(S.composeToolbar)].filter((tr) => !tr.hasAttribute(marker));
  }

  // Where to put the button inside a toolbar row: after the Send cell, or at the start.
  function buttonSlot(toolbar) {
    const send = toolbar.querySelector(S.sendCell);
    return send ? { parent: toolbar, after: send } : { parent: toolbar, after: null };
  }

  // The editable body that belongs to a toolbar: walk up until a container holds one.
  function composeBodyFor(toolbar) {
    let el = toolbar;
    for (let i = 0; el && i < 15; i++, el = el.parentElement) {
      const body = el.querySelector(S.composeBody);
      if (body) return body;
    }
    return null;
  }

  // The visible conversation, newest message last. Empty array for a new message.
  function readThread(limit) {
    const subjectEl = [...document.querySelectorAll(S.threadSubject)].find(visible);
    const messages = [...document.querySelectorAll(S.threadMessage)]
      .filter(visible)
      .map((m) => {
        const s = m.querySelector(S.messageSender);
        const bodyEl = m.querySelector(S.messageBody);
        if (!bodyEl) return null;
        const copy = bodyEl.cloneNode(true);
        copy.querySelectorAll(S.quotedParts).forEach((q) => q.remove());
        const text = clean(blockText(copy));
        if (!text) return null;
        const name = s ? (s.getAttribute('name') || s.textContent || '').trim() : '';
        const email = s ? (s.getAttribute('email') || '').trim() : '';
        return { from: name && email ? `${name} <${email}>` : name || email || 'Unknown', text };
      })
      .filter(Boolean);
    return { subject: subjectEl ? clean(subjectEl.textContent) : '', messages: messages.slice(-limit) };
  }

  self.LETT_GMAIL = Object.freeze({ S, findNewComposeToolbars, buttonSlot, composeBodyFor, readThread });
})();
