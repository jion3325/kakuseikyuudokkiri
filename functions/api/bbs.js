export async function onRequestGet(context) {
  const kv = context.env.BBS_KV;
  let posts = await kv.get("posts", { type: "json" });

  // まだ書き込みがない場合の初期レス（1レス目）
  if (!posts || posts.length === 0) {
    posts = [
      {
        name: "管理人",
        date: "2026/12/13(日) 00:00:00",
        id: "ADMIN01",
        body: "みんなの掲示板へようこそ！\n名前を空欄のまま書くと「名無しさん」になります。\nレス番号（1 : など）を押すと >>1 で返信できます。"
      }
    ];
  }

  return new Response(JSON.stringify(posts), {
    headers: { "Content-Type": "application/json" }
  });
}

export async function onRequestPost(context) {
  const kv = context.env.BBS_KV;
  const { name, body } = await context.request.json();

  if (!body || !body.trim()) {
    return new Response(JSON.stringify({ error: "本文が空です" }), { status: 400 });
  }

  // 日本時間の現在日時を作成
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  const dateStr = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${String(now.getUTCDate()).padStart(2, "0")}(${days[now.getUTCDay()]}) ${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")}:${String(now.getUTCSeconds()).padStart(2, "0")}`;

  // 簡易IDの生成（IPアドレスと日付から生成）
  const ip = context.request.headers.get("CF-Connecting-IP") || "guest";
  const rawId = btoa(`${ip}-${now.getUTCDate()}`).replace(/[^a-zA-Z0-9]/g, "");
  const id = rawId.slice(0, 7).toUpperCase();

  let posts = await kv.get("posts", { type: "json" });
  if (!posts || posts.length === 0) {
    posts = [
      {
        name: "管理人",
        date: "2026/12/13(日) 00:00:00",
        id: "ADMIN01",
        body: "みんなの掲示板へようこそ！\n名前を空欄のまま書くと「名無しさん」になります。\nレス番号（1 : など）を押すと >>1 で返信できます。"
      }
    ];
  }

  // 新しいレスを追加（最大200件まで保持）
  posts.push({
    name: (name || "名無しさん").slice(0, 20),
    date: dateStr,
    id: id,
    body: body.slice(0, 500)
  });
  if (posts.length > 200) {
    posts = posts.slice(-200);
  }

  await kv.put("posts", JSON.stringify(posts));

  return new Response(JSON.stringify(posts), {
    headers: { "Content-Type": "application/json" }
  });
}
