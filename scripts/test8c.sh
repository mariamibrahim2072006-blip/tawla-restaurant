#!/usr/bin/env bash
API=https://tawla-restaurant.vercel.app/api
TOK=$(curl -s -X POST "$API/auth/login" -H 'content-type: application/json' -d '{"pin":"1234"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
H="authorization: Bearer $TOK"
J='content-type: application/json'

echo "-- shifts"
curl -s "$API/hr/shifts" -H "$H" | head -c 400; echo
echo "-- schedule (week)"
curl -s "$API/hr/schedule" -H "$H" | python3 -c 'import sys,json;d=json.load(sys.stdin);print("from",d["from"],"to",d["to"],"assign",len(d["assignments"]),"emps",len(d["employees"]),"shifts",len(d["shifts"]),"holidays",len(d["holidays"]))'
echo "-- assign emp5 tomorrow evening shift"
TOM=$(date -d tomorrow +%Y-%m-%d)
curl -s -X POST "$API/hr/schedule" -H "$H" -H "$J" -d "{\"employee_id\":5,\"shift_id\":2,\"work_date\":\"$TOM\"}" | head -c 300; echo
echo "-- bulk assign emps 1,2 next 7 days weekdays"
curl -s -X POST "$API/hr/schedule/bulk" -H "$H" -H "$J" -d "{\"shift_id\":1,\"employee_ids\":[1,2],\"from\":\"$TOM\",\"to\":\"2026-12-20\",\"weekdays\":[0,1,2,3,4,6]}" | head -c 200; echo
echo "-- swap request"
SHIFT_ROW=$(curl -s "$API/hr/schedule" -H "$H" | python3 -c 'import sys,json;d=json.load(sys.stdin);a=[x for x in d["assignments"] if x["employee_id"]==1 and x["work_date"]>"2026-12-06"];print(a[0]["id"] if a else "")')
echo "shift row $SHIFT_ROW"
curl -s -X POST "$API/hr/swaps" -H "$H" -H "$J" -d "{\"employee_shift_id\":$SHIFT_ROW,\"to_employee_id\":3,\"note\":\"ظرف عائلي\"}" | head -c 300; echo
SW=$(curl -s "$API/hr/swaps" -H "$H" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["swaps"][0]["id"] if d["swaps"] else "")')
echo "-- approve swap $SW"
curl -s -X POST "$API/hr/swaps/$SW/decide" -H "$H" -H "$J" -d '{"decision":"approved"}' | head -c 200; echo
echo "-- leave request"
curl -s -X POST "$API/hr/leaves" -H "$H" -H "$J" -d '{"employee_id":2,"kind":"annual","from_date":"2026-12-15","to_date":"2026-12-16","reason":"سفر"}' | head -c 300; echo
LV=$(curl -s "$API/hr/leaves" -H "$H" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["leaves"][0]["id"] if d["leaves"] else "")')
echo "-- approve leave $LV"
curl -s -X POST "$API/hr/leaves/$LV/decide" -H "$H" -H "$J" -d '{"decision":"approved"}' | head -c 200; echo
echo "-- holidays"
curl -s "$API/hr/holidays" -H "$H" | head -c 300; echo
echo "-- attendance for 2026-12-15 (leave rows)"
curl -s "$API/hr/attendance?date=2026-12-15" -H "$H" | python3 -c 'import sys,json;d=json.load(sys.stdin);print([(r["employee"],r["day_status"]) for r in d["attendance"]])'
