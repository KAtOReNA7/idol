# 12 月 14 日 · 四场日本电视舞台复核

北京时间 2026 年 12 月 14 日 01:11–01:21。四场均未找到可确认与原版同剪辑、可在本站播放的新来源。保留[四条原绑定](../../../apps/idol-site/data/stage-videos.json)、节目出处和已有评分。[v235 正式页](../evidence/20261122-v235/formal-scores-and-stages.json)当时逐项核到四个出处、零个站内高清入口。本轮只读公开资料，没有启动播放器、选档、读取私人数据或改动线上记录，无法更新实播通过率。解码尺寸、账号最高档与码率均未测得。

## 四场逐项结论

| 需保留的准确版本 | 这次核到的节目方资料 | 仍不能替换的原因 |
| --- | --- | --- |
| IVE《CRUSH》 · 日本电视台 with MUSIC，2024-09-14，P2 | [日本电视台节目目录](https://www.ntv.co.jp/withmusic/json_cms/artist_backnumber.json)当期七组含 IVE，条目仅列名字与图片。[IVE 官网](https://ive-official.jp/mob/news/diarKijiShw.php?site=DIVE&id=278471)列《CRUSH》和《LOVE DIVE》两首 | [Ann Youngz 上传](https://www.youtube.com/watch?v=pqLUJfICKkA)标 3 分 27 秒，只注明日期和歌名。[旧 HDR10 线索](https://www.youtube.com/watch?v=eiIXLfJwyoM)标 3 分 30 秒。二者均返回嵌入信息，但无发行方授权或整段与 P2 一致的证据。标题中的 4K 不能证明解码画质 |
| tripleS ∞!《Password》 · TBS PLAYLIST，2025-11-25 期，次日凌晨，P1 | [TBS 档案](https://www.tbs.co.jp/playlist-tbs/archive/20251125/)列八人分队的作品介绍和曲名。[第三方节目目录](https://sssflix.vercel.app/)第 1382 项指向 [KNSc9jGIV24](https://youtu.be/KNSc9jGIV24)，标 11 月 26 日、八人、5 分 33 秒 | 该地址的 [YouTube oEmbed](https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DKNSc9jGIV24&format=json) 返回 404。无法确认它与既有 P1 的关系。[同日另一条](https://www.dailymotion.com/video/x9ui8b4)是 PIVIM 采访 |
| STAYC 日版《Teddy Bear》 · 东京电视台 Premium MelodiX!，2023-05-01，P1 内 18:05–21:13 | [5 月节目单](https://www.tv-tokyo.co.jp/melodix_premium/backnumber/202305.html#230501)与[出演者目录](https://www.tv-tokyo.co.jp/melodix_premium/artistlist/index.html)同指 5 月 1 日，节目单列当晚 26:50 开播。原表演区间为 188 秒 | [国际站线索](https://www.bilibili.tv/en/video/4786993177041408)为旧目录标为 191 秒的 [Premium 转载](../evidence/20261029-multiplatform/research-other.json)。此次返回 412，不能仅凭相差 3 秒判断剪辑。另见[二月 Showcase](https://www.dailymotion.com/video/x8ia3dd)，场次不同 |
| IVE 日版《ELEVEN》 · 朝日电视台 MUSIC STATION，2022-10-14，P1 | [IVE 日本官网当期公告](https://ive-official.jp/mob/news/diarKijiShw.php?site=DIVE&id=203648)载明当晚 21:00 日本音乐节目首次现场演唱日版曲目。原上传登记的 10 月 21 日是另一日期 | [两条](https://www.youtube.com/watch?v=2SH8rZqED5A)[去伴奏上传](https://www.youtube.com/watch?v=_8eIHnK6Wnc)标题都标明 MR Removed，音轨不符。[OK Video 旧对照](../evidence/20261122-v232/ok-stage-search.json)虽多处同场，但节目导入剪辑有差异，不能按完整 P1 处理 |

## 查找范围和后续验收

查过 11 月 22 日以后公开检索到的新增线索、各节目目录，以及 TVer 的 [with MUSIC](https://tver.jp/series/srovpkyy07) 与 [Premium MelodiX!](https://tver.jp/series/sr1xfgsoox) 等公开索引。TVer 只核到可检索的公开信息，未检查客户端加载后的内容。该范围内未找到可确认回次的完整视频。Dailymotion 四组查询的首批共 304 项，去重 303 个 ID。标题和说明中同时匹配团体、曲名及日期或节目的线索只有上述采访。部分 Sony、朝日电视台、国际站和 YouTube 网页限制访问，未尝试绕过。结果仅覆盖本轮可读资料。[逐项 ID、查询条件与响应状态](../evidence/20261214-broadcast-check/public-metadata.json)

开发者下一次收到播出方许可、同场完整视频或可保证最高画质的合作接口时，按[已核节目和权利范围](20261122-exact-stage-rights.md)复查。先比对首尾、音轨、片段与原评分归属。B 站需先确认能按原片与账号最高可用画质起播且不降档。[v230 四场菜单](../evidence/20261122-v230/isolated-bilibili-stage-menus.json)仅记录暂停时自动 360P，本次未重复试低清。合格候选再用 Codex 内置浏览器在本站静音短播，记录两个递增进度、实际解码宽高、选档是否外跳和可独立取得的码率。取得结果即停。
