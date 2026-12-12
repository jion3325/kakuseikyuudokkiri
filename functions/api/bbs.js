export async function onRequestGet(context) {
  try {
    const kv = context.env.BBS_KV;
    if (!kv) {
      return new Response(JSON.stringify([
        { name: "システム通知", date: "設定確認", id: "ERROR", body: "BBS_KVが設定されていません。" }
      ]), { headers: { "Content-Type": "application/json" } });
    }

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

    return new Response(JSON.stringify(posts), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify([
      { name: "エラー", date: "DEBUG", id: "ERR500", body: `サーバーエラー: ${err.message}` }
    ]), { headers: { "Content-Type": "application/json" } });
  }
}

export async function onRequestPost(context) {
  try {
    const kv = context.env.BBS_KV;
    const { name, body } = await context.request.json();
    if (!body || !body.trim()) {
      return new Response(JSON.stringify({ error: "本文が空です" }), { status: 400 });
    }

    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const days = ["日", "月", "火", "水", "木", "金", "土"];
    const dateStr = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${String(now.getUTCDate()).padStart(2, "0")}(${days[now.getUTCDay()]}) ${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")}:${String(now.getUTCSeconds()).padStart(2, "0")}`;

    const ip = context.request.headers.get("CF-Connecting-IP") || "guest";
    const rawId = btoa(`${ip}-${now.getUTCDate()}`).replace(/[^a-zA-Z0-9]/g, "");
    const id = rawId.slice(0, 7).toUpperCase();

    let posts = await kv.get("posts", { type: "json" }) || [];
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
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}

// 管理者用：投稿の削除処理
export async function onRequestDelete(context) {
  try {
    const kv = context.env.BBS_KV;
    const adminKey = context.env.ADMIN_KEY;
    const { key, index, clearAll } = await context.request.json();

    // サーバー側で管理者キーを厳密にチェック
    if (!adminKey || key !== adminKey) {
      return new Response(JSON.stringify({ error: "管理者権限がありません（キーが一致しません）" }), {
        status: 403,
        headers: { "Content-Type": "application/json" }
      });
    }

    let posts = await kv.get("posts", { type: "json" }) || [];

    if (clearAll) {
      posts = [];
    } else if (typeof index === "number" && index >= 0 && index < posts.length) {
      posts.splice(index, 1);
    }

    await kv.put("posts", JSON.stringify(posts));

    return new Response(JSON.stringify(posts), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
