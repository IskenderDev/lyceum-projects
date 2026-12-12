// Заглушка Claude API для тестов. Отвечает в том же формате, что и настоящий API (tool_use),
// и запоминает, не попали ли в запрос ФИО, телефоны, почта или Telegram.
import http from "http";

const port = Number(process.argv[2] || 4010);
const FORBIDDEN = [
  "Садыков", "Жумабекова", "Абдыкалыков", "Касымова", "Орозбеков", "Исакова", "Мамбетов", "Турдубаева", "Сыдыков", "Бообекова",
  "Ниязов", "Абдраева", "Токтоматов", "Эсенгулова", "Чынгышев", "Курманов", "Байматова", "Алиев",
  "Токтосунова", "Осмонов", "Асанова", "+996", "@example", "@emir", "@aida", "@timur", "@bekzat", "@arsen", "@aliya", "@sezim",
];
const state = { requests: 0, violations: [] };

function reply(res, code, body) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

http
  .createServer((req, res) => {
    if (req.url === "/__health") return reply(res, 200, { ok: true });
    if (req.url === "/__state") return reply(res, 200, state);
    if (req.url === "/__reset") {
      state.requests = 0;
      state.violations = [];
      return reply(res, 200, { ok: true });
    }
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      state.requests++;
      for (const f of FORBIDDEN) if (raw.includes(f)) state.violations.push(f);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return reply(res, 400, { type: "error", error: { type: "invalid_request_error", message: "bad json" } });
      }
      const text = String(body.messages?.[0]?.content ?? "");
      const tool = body.tools?.[0]?.name;
      const msg = (input, name) =>
        reply(res, 200, {
          id: "msg_mock", type: "message", role: "assistant", model: body.model,
          content: [{ type: "tool_use", id: "toolu_mock", name, input }],
          stop_reason: "tool_use", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 },
        });
      if (tool === "return_matches") {
        const query = (text.match(/^Запрос: (.*)$/m)?.[1] ?? "").toLowerCase();
        if (/корм/i.test(query)) return reply(res, 500, { type: "error", error: { type: "api_error", message: "mock failure" } });
        const cards = JSON.parse(text.slice(text.indexOf("Проекты:\n") + 9));
        let matches = [];
        if (query.includes("фермер")) {
          matches = cards
            .filter((c) => c.tags.some((t) => /Сельское хозяйство|для: Фермеры/.test(t)))
            .map((c) => ({ n: c.n, reason: `Проект про сельское хозяйство, адресован фермерам: «${c.title}».` }));
        }
        return msg({ matches }, "return_matches");
      }
      if (tool === "suggest") {
        return msg({ topics: ["Сельское хозяйство и животноводство"], audiences: ["Фермеры"], keywords: ["корма", "скот"] }, "suggest");
      }
      return reply(res, 400, { type: "error", error: { type: "invalid_request_error", message: "unknown tool" } });
    });
  })
  .listen(port, "127.0.0.1", () => console.log(`mock AI on ${port}`));
