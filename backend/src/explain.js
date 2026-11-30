// =============================================================
//  "Explain with AI": turns the last minute of metrics into words
//  -------------------------------------------------------------
//  With ANTHROPIC_API_KEY set -> asks Claude.
//  Without a key -> a rule-based explanation (so the demo always works).
// =============================================================

function summarize(history, link) {
  const lanes = ['tcp', 'udp', 'arq'];
  const out = { link, lanes: {} };
  for (const lane of lanes) {
    const points = history.map((h) => h.lanes[lane]).filter(Boolean);
    const rtts = points.map((p) => p.rttAvg).filter((v) => v !== null);
    const last = points[points.length - 1] || {};
    out.lanes[lane] = {
      rttAvgMs: rtts.length ? +(rtts.reduce((a, b) => a + b, 0) / rtts.length).toFixed(1) : null,
      rttMaxMs: rtts.length ? Math.max(...rtts) : null,
      rttP95Ms: last.rttP95 ?? null,
      jitterMs: last.jitter ?? null,
      lossPct: last.lossPct ?? null,
      totals: last.totals || null,
      extra: {
        handshakeMs: last.handshakeMs,
        rtoMs: last.rto,
        state: last.state,
      },
    };
  }
  return out;
}

function ruleBased(s, lang) {
  const uz = lang === 'uz';
  const { tcp, udp, arq } = s.lanes;
  const lines = [];
  const L = s.link;

  if (udp.extra.state !== 'up' && tcp.extra.state !== 'up') {
    return uz
      ? "Echo serverga ulanib bo'lmayapti. `npm run echo` ishga tushganini va ECHO_HOST to'g'riligini tekshiring."
      : 'The echo server is unreachable. Check that `npm run echo` is running and ECHO_HOST is correct.';
  }

  if (uz) {
    lines.push(`Tarmoq sozlamasi: ${L.lossPct}% yo'qotish, ${L.delayMs} ms kechikish, ±${L.jitterMs} ms jitter.`);
    if (udp.lossPct > 0)
      lines.push(`• UDP oxirgi 10 soniyada ${udp.lossPct}% paketni yo'qotdi. UDP buni o'zi bilmaydi: biz faqat seq raqami javobsiz qolgani uchun sezdik.`);
    else lines.push('• UDP hozir paket yo\'qotmayapti, chunki tarmoq toza.');
    if (udp.totals?.reordered > 0)
      lines.push(`• UDP'da ${udp.totals.reordered} ta paket tartibsiz keldi. Jitter tufayli keyingi paket oldingisidan oldin yetib keldi. TCP'da bu hech qachon bo'lmaydi.`);
    if (arq.totals?.retransmits > 0)
      lines.push(`• Reliable UDP ${arq.totals.retransmits} marta qayta yubordi va yetkazish ${arq.lossPct === 0 ? '100%' : `${(100 - arq.lossPct).toFixed(1)}%`} bo'ldi. Narxi: eng yomon latency ${arq.rttMaxMs} ms gacha oshdi. TCP ichida ham aynan shu sodir bo'ladi.`);
    lines.push(`• TCP: yo'qotish 0%, chunki kernel buni yashiradi. Handshake ${tcp.extra.handshakeMs ?? '—'} ms oldi: ma'lumot yuborishdan oldin bitta to'liq round-trip.`);
    if (L.jitterMs > 0 && tcp.rttMaxMs && udp.rttMaxMs && tcp.rttMaxMs > udp.rttMaxMs)
      lines.push(`• TCP'ning maksimal latency'si (${tcp.rttMaxMs} ms) UDP'nikidan (${udp.rttMaxMs} ms) katta. Bu head-of-line blocking: kechikkan xabar orqasidagilarni ham ushlab turadi.`);
    lines.push('Xulosa: video qo\'ng\'iroq va o\'yinlar UDP\'ni tanlaydi (eski paketni kutgandan yangisi yaxshi). Fayl, bank va chat esa TCP\'ni tanlaydi (har bir bayt muhim).');
  } else {
    lines.push(`Link: ${L.lossPct}% loss, ${L.delayMs} ms delay, ±${L.jitterMs} ms jitter.`);
    if (udp.lossPct > 0)
      lines.push(`• UDP lost ${udp.lossPct}% of probes in the last 10 s. UDP itself never reports this; we only know because sequence numbers went unanswered.`);
    else lines.push('• UDP is not losing packets: the link is clean.');
    if (udp.totals?.reordered > 0)
      lines.push(`• ${udp.totals.reordered} UDP packets arrived out of order (jitter let later packets overtake earlier ones). TCP never shows this.`);
    if (arq.totals?.retransmits > 0)
      lines.push(`• Reliable UDP retransmitted ${arq.totals.retransmits} times to deliver ${arq.lossPct === 0 ? '100%' : `${(100 - arq.lossPct).toFixed(1)}%`} of messages, at the cost of latency spikes up to ${arq.rttMaxMs} ms. This is what TCP does inside the kernel.`);
    lines.push(`• TCP: 0% loss because the kernel hides it. Handshake took ${tcp.extra.handshakeMs ?? '—'} ms: one full round trip before any data.`);
    if (L.jitterMs > 0 && tcp.rttMaxMs && udp.rttMaxMs && tcp.rttMaxMs > udp.rttMaxMs)
      lines.push(`• TCP's worst latency (${tcp.rttMaxMs} ms) is above UDP's (${udp.rttMaxMs} ms): head-of-line blocking, where one slow message holds up the ones behind it.`);
    lines.push('Takeaway: video calls and games pick UDP (a fresh packet beats a late one); files, banking and chat pick TCP (every byte matters).');
  }
  return lines.join('\n');
}

export async function explain({ history, link, lang = 'en', apiKey, model }) {
  const summary = summarize(history, link);

  if (!apiKey) {
    return { source: 'rules', text: ruleBased(summary, lang) };
  }

  const language = lang === 'uz' ? 'Uzbek (Latin script)' : 'English';
  const prompt =
    `You are a networking teacher looking at a live TCP vs UDP monitoring dashboard.\n` +
    `Lanes: "tcp" = real TCP connection; "udp" = raw UDP datagrams; "arq" = reliable UDP with ` +
    `retransmissions (a mini re-implementation of TCP's reliability).\n` +
    `Loss is simulated at application level on UDP lanes only; TCP gets delay/jitter only.\n\n` +
    `Metrics for the last ~60 s:\n${JSON.stringify(summary, null, 2)}\n\n` +
    `In ${language}, explain in 5-7 short bullet points what is happening and WHY, ` +
    `referring to concrete numbers. End with one sentence on which protocol fits which real app. ` +
    `Plain text, no markdown headers.`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 700,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = await res.json();
    const text = data.content?.map((c) => c.text || '').join('').trim();
    return { source: 'ai', text: text || ruleBased(summary, lang) };
  } catch (err) {
    return { source: 'rules', text: ruleBased(summary, lang), warning: `AI unavailable (${err.message}), showing rule-based analysis.` };
  }
}
