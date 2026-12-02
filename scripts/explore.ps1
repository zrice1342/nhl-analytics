$GAME = "2024020600"
$DATE = "2025-01-09"

curl.exe -s "https://api-web.nhle.com/v1/score/$DATE"                    -o raw_score.json
curl.exe -s "https://api-web.nhle.com/v1/schedule/$DATE"                 -o raw_schedule.json
curl.exe -s "https://api-web.nhle.com/v1/gamecenter/$GAME/landing"       -o raw_landing.json
curl.exe -s "https://api-web.nhle.com/v1/gamecenter/$GAME/boxscore"      -o raw_boxscore.json
curl.exe -s "https://api-web.nhle.com/v1/gamecenter/$GAME/right-rail"    -o raw_rightrail.json
curl.exe -s "https://api-web.nhle.com/v1/meta/game/$GAME"                -o raw_meta.json
curl.exe -s "https://api-web.nhle.com/v1/gamecenter/$GAME/play-by-play"  -o raw_pbp.json
curl.exe -s "https://api-web.nhle.com/v1/wsc/play-by-play/$GAME"         -o raw_wsc.json
curl.exe -s "https://api.nhle.com/stats/rest/en/shiftcharts?cayenneExp=gameId=$GAME" -o raw_shifts.json

Get-ChildItem raw_*.json | Sort-Object Length -Descending | Format-Table Name, Length