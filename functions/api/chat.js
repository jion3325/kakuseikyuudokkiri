export async function onRequestPost(context) {
  try {
    const { message } = await context.request.json();
    const apiKey = context.env.GEMINI_API_KEY; // Cloudflare側で設定する環境変数

    // 無料枠で高速な gemini-4-hydrogen を使用（必要に応じて変更可）
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: "あなたはこのWebサイトの案内スタッフです。親切で簡潔に答えてください。" }]
        },
        contents: [
          { role: "user", parts: [{ text: message }] }
        ]
      })
    });

    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "返答を取得できませんでした。";

    return new Response(JSON.stringify({ reply }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ reply: "エラーが発生しました。" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
