export async function onRequestPost(context) {
  try {
    const apiKey = context.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ reply: "APIキーが設定されていません。" }), { status: 500 });
    }

    const body = await context.request.json();
    const rawHistory = (body.history || []).slice(-10);

    // Gemini APIは「user」と「model」が厳密に交互である必要があるため自動整形する
    const contents = [];
    for (const item of rawHistory) {
      if (
        !item.text ||
        item.text === "考え中..." ||
        item.text.startsWith("返答を取得できませんでした") ||
        item.text.startsWith("通信制限またはAPIエラーです")
      ) {
        continue;
      }
      const role = item.role === "user" ? "user" : "model";

      if (contents.length === 0 && role === "model") continue;

      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts[0].text += "\n" + item.text;
      } else {
        contents.push({
          role: role,
          parts: [{ text: item.text }]
        });
      }
    }

    if (contents.length === 0 && body.message) {
      contents.push({
        role: "user",
        parts: [{ text: body.message }]
      });
    }

    // ▼ モデル名を gemini-3.5-flash-lite に更新
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: "あなたはWebサイトの親切なAIアシスタントです。これまでの会話の流れを踏まえて、簡潔で分かりやすく回答してください。" }]
        },
        contents: contents
      })
    });

    const data = await response.json();

    if (!response.ok || data.error) {
      const errMsg = data.error?.message || `HTTP ${response.status}`;
      return new Response(JSON.stringify({ reply: `通信制限またはAPIエラーです（少し待ってから再送してください）: ${errMsg}` }), {
        headers: { "Content-Type": "application/json" }
      });
    }

    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "返答が空でした。もう一度送信してみてください。";

    return new Response(JSON.stringify({ reply }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ reply: `エラーが発生しました: ${err.message}` }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
