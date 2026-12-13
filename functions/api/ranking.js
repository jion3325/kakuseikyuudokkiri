export async function onRequestGet(context) {
  try {
    const kv = context.env.BBS_KV;
    const url = new URL(context.request.url);
    const game = url.searchParams.get("game") || "ice";

    const list = (await kv.get(`rank_${game}`, { type: "json" })) || [];
    return new Response(JSON.stringify(list), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify([]), { status: 500 });
  }
}

export async function onRequestPost(context) {
  try {
    const kv = context.env.BBS_KV;
    const { game, name, score } = await context.request.json();

    if (!["ice", "shooter"].includes(game) || typeof score !== "number" || score <= 0) {
      return new Response(JSON.stringify({ error: "無効なスコアです" }), { status: 400 });
    }

    // 異常なチートスコアの簡易ブロック
    if ((game === "ice" && score > 10000) || (game === "shooter" && score > 1000000)) {
      return new Response(JSON.stringify({ error: "スコアが上限を超えています" }), { status: 400 });
    }

    let list = (await kv.get(`rank_${game}`, { type: "json" })) || [];
    const playerName = (name || "名無しプレイヤー").trim().slice(0, 14) || "名無しプレイヤー";

    list.push({
      name: playerName,
      score: Number(score.toFixed(2)),
      date: new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
    });

    // スコアが高い順に並べて上位10名だけ保存
    list.sort((a, b) => b.score - a.score);
    list = list.slice(0, 10);

    await kv.put(`rank_${game}`, JSON.stringify(list));

    return new Response(JSON.stringify(list), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
}
