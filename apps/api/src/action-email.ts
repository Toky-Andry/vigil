function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function actionEmail({ url, subject, title, intro, validity, safety, action, role, incident }: {
  url: URL; subject: string; title: string; intro: string; validity: string; safety: string;
  action: string; role?: "admin" | "viewer";
  incident?: { label: string; tone: "critical" | "warning" | "resolved" | "info" };
}) {
  const link = escapeHtml(url.href);
  const tones = { critical: "#b42318", warning: "#92400e", resolved: "#047857", info: "#2053bf" };
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#eef2f9;font-family:Arial,sans-serif;color:#25334b">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(title)}. ${escapeHtml(validity)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;text-align:left">
<tr><td bgcolor="#151b28" style="padding:21px 26px;border-radius:16px 16px 0 0;color:#ffffff;font-size:20px;font-weight:bold">
<span style="color:#adc6ff;font-size:24px">V</span>&nbsp; Vigil${role ? ' <span style="font-size:13px;color:#adc6ff">&nbsp; &#9993;&nbsp; Invitation</span>' : ""}</td></tr>
<tr><td style="padding:28px 26px;font-size:15px;line-height:1.6">
${incident ? `<p style="margin:0 0 12px;font-size:13px;font-weight:bold;color:${tones[incident.tone]}">&#9679;&nbsp; ${escapeHtml(incident.label)}</p>` : ""}
<h1 style="margin:0 0 12px;color:#151b28;font-size:23px;line-height:1.25">${escapeHtml(title)}</h1>
<p style="margin:0;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(intro)}</p>
${role ? `<div style="margin-top:20px;background:#eef3ff;border-radius:10px;padding:14px 16px;color:#223960">
<strong style="font-size:15px">${role === "admin" ? "Administrateur" : "Observateur"}</strong><br>
<span style="font-size:14px">${role === "admin" ? "Vous pourrez ajouter des serveurs, révoquer leurs clés, modifier les règles et gérer les essais." : "Vous pourrez consulter les serveurs, les alertes et les incidents en lecture seule."}</span></div>` : ""}
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0"><tr>
<td bgcolor="#2053bf" style="border-radius:8px;padding:13px 22px"><a href="${link}" style="display:block;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold">${escapeHtml(action)}</a></td>
</tr></table>
<p style="font-size:14px;margin:0 0 20px">${escapeHtml(validity)}</p>
<p style="border-top:1px solid #dfe5f0;padding-top:18px;margin:0 0 6px;font-size:13px;color:#495973">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur.</p>
<a href="${link}" style="font-size:12px;color:#2053bf;word-break:break-all;overflow-wrap:anywhere">${link}</a>
</td></tr></table>
<p style="font-size:12px;color:#495973;line-height:1.5">${escapeHtml(safety)}</p>
</td></tr></table></body></html>`;
}
