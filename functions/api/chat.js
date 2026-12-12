export async function onRequestPost(context) {
  try {
    const apiKey = context.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ reply: "APIキーが設定されていません。" }), { status: 500 });
    }

    const body = await context.request.json();
    const history = body.history || [];

    // Gemini API の形式に変換
    const contents = history.map(item => ({
      role: item.role === "user" ? "user" : "model",
      parts: [{ text: item.text }]
    }));

    // もし履歴が空で単発メッセージが来た場合の保険
    if (contents.length === 0 && body.message) {
      contents.push({
        role: "user",
        parts: [{ text: body.message }]
      });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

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
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "返答を取得できませんでした。";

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
