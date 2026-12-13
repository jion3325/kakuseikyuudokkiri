// IPアドレスと日付から掲示板風の固有ID（8桁）を生成する関数
async function generateBbsId(ip, dateKey) {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${ip}-${dateKey}-bbs-salt`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const base64 = btoa(String.fromCharCode(...hashArray))
    .replace(/[^a-zA-Z0-9]/g, "");
  return base64.slice(0, 8);
}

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
          name: "管理者",
          date: "2026/12/13(日) 00:00:00",
          id: "admin",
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
    const serverAdminKey = context.env.ADMIN_KEY;
    const { name, body, adminKey } = await context.request.json();

    if (!body || !body.trim()) {
      return new Response(JSON.stringify({ error: "本文が空です" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    // 管理者キーが一致しているか厳密に判定
    const isAdmin = Boolean(serverAdminKey && adminKey && adminKey === serverAdminKey);

    let postName = (name || "").trim();
    let postId = "";

    // 日本時間の現在日時
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const days = ["日", "月", "火", "水", "木", "金", "土"];
    const dateKey = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}`;
    const dateStr = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${String(now.getUTCDate()).padStart(2, "0")}(${days[now.getUTCDay()]}) ${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")}:${String(now.getUTCSeconds()).padStart(2, "0")}`;

    if (isAdmin) {
      // 管理者権限がある場合：名前は「管理者」、IDは「admin」に強制設定
      postName = "管理者";
      postId = "admin";
    } else {
      // 一般ユーザーの場合：「管理者」を含む名前や類似名をブロック
      const normalized = postName.replace(/\s+/g, "").toLowerCase();
      if (normalized.includes("管理者") || normalized.includes("管理人") || normalized === "admin") {
        return new Response(JSON.stringify({ error: "「管理者」という名前は使用できません。" }), {
          status: 403,
          headers: { "Content-Type": "application/json" }
        });
      }

      postName = (postName || "名無しさん").slice(0, 20);
      const ip = context.request.headers.get("CF-Connecting-IP") ||
                 context.request.headers.get("X-Forwarded-For")?.split(",")[0].trim() ||
                 "unknown-ip";
      postId = await generateBbsId(ip, dateKey);
    }

    let posts = await kv.get("posts", { type: "json" }) || [];
    posts.push({
      name: postName,
      date: dateStr,
      id: postId,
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
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

export async function onRequestDelete(context) {
  try {
    const kv = context.env.BBS_KV;
    const adminKey = context.env.ADMIN_KEY;
    const { key, index, clearAll } = await context.request.json();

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
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
