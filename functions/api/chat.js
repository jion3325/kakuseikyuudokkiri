export async function onRequestPost(context) {
  try {
    const apiKey = context.env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ reply: "APIキーが設定されていません。" }), { status: 500 });
    }

    const body = await context.request.json();
    // 無料枠制限とエラー防止のため、直近10件（5往復分）だけを使う
    const rawHistory = (body.history || []).slice(-10);

    // Gemini APIは「user」と「model」が厳密に交互である必要があるため自動整形する
    const contents = [];
    for (const item of rawHistory) {
      if (!item.text || item.text === "考え中..." || item.text.startsWith("返答を取得できませんでした")) {
        continue;
      }
      const role = item.role === "user" ? "user" : "model";

      // 最初の発言が model の場合はスキップ
      if (contents.length === 0 && role === "model") continue;

      // 同じ role が連続した場合は前のメッセージに結合して交互を保つ
      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts[0].text += "\n" + item.text;
      } else {
        contents.push({
          role: role,
          parts: [{ text: item.text }]
        });
      }
    }

    // 履歴が空だった場合の保険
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

    // エラーが返ってきた場合は具体的な理由を表示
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
