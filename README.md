# pixel-night

Claude Code の壁紙テーマ（mod）です。雨の夜、山あいの田んぼ沿いで蛍光灯に照らされた木造のバス待合小屋を、640×360 のドット絵で描きます。

- 奥に山並みと杉林、中景に水を張った田んぼと灯りのともる農家、左に電柱と柿の木、右にトタン屋根の待合小屋
- 雨・雲・霧がゆっくり動きます（点滅に見えない速さに抑えています）
- 画面中央は会話の列に隠れるため、見せたい物は左右に寄せています
- デスクトップアプリとモバイルアプリで表示されます（ダークテーマのみ）

## インストール

ターミナルの Claude Code のプロンプトで:

```
/plugin install pixel-night --marketplace daiki0828/claude-code-pixel-night
```

`Add marketplace?` には `y`、続けてインストール範囲（user が先頭）を Enter で選びます。

シェルから:

```
claude plugin install pixel-night --marketplace daiki0828/claude-code-pixel-night
```

デスクトップアプリ（`/plugin` が使えない場所）では、入力欄の横の + → Plugins → Add marketplace に `daiki0828/claude-code-pixel-night` を入れ、Add plugin で追加します。

すでに開いているセッションには `/reload-plugins` で反映されます。

## 暗さの調整

`hooks/register.tsx` の `NIGHT_SHADE`（0〜1）で全体の暗さを変えられます。街灯・蛍光灯・窓の灯りは暗さの影響を受けません。
