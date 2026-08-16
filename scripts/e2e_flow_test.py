#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v3 Demo 业务闭环测试：直连 NestJS 3000 + 构造 webuser 头（四角色）"""
import json
import time
import urllib.error
import urllib.request

BASE = "http://localhost:3100/app/app_17c3k815n9w"
CSRF = "x"
INV_NO = f"TEST-{int(time.time())}-001"


def load_webuser() -> dict:
    with open("/home/debian/invoice-reimbursement/source/.env.local") as f:
        for line in f:
            if line.startswith("SUDA_WEBUSER="):
                wu = json.loads(json.loads(line.split("=", 1)[1].strip()))
                wu["roles"] = ["submitter", "approver", "finance", "admin"]
                return wu
    raise RuntimeError("SUDA_WEBUSER missing")


WEBUSER = json.dumps(load_webuser(), ensure_ascii=True)


def call(method: str, path: str, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        BASE + path,
        data=data,
        method=method,
        headers={
            "Content-Type": "application/json",
            "Cookie": f"suda-csrf-token={CSRF}",
            "X-Suda-Csrf-Token": CSRF,
            "x-larkgw-suda-webuser": WEBUSER,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")
        try:
            body = json.loads(body)
        except Exception:
            pass
        return e.code, body


def show(label: str, status: int, payload):
    print(f"[{label}] http={status} :: {json.dumps(payload, ensure_ascii=False)[:400]}")


inv = {
    "invoiceNumber": INV_NO,
    "invoiceDate": "2026-08-14",
    "amount": 1234.56,
    "taxAmount": 56.00,
    "sellerName": "测试出行服务有限公司",
    "buyerName": "AlphaCore",
    "category": "transport",
    "fileUrl": "https://example.com/invoices/test-001.png",
    "fileType": "image",
}

s, r = call("POST", "/api/invoices", inv)
show("1.创建发票", s, r)
assert s == 201 or s == 200, r
inv_id = r["id"]

s, r = call("POST", "/api/invoices", {**inv, "amount": 100, "category": "other"})
show("2.重复发票号拦截(期望409)", s, r)
assert s == 409, r

s, r = call(
    "POST",
    "/api/reimbursements/smart-submit",
    {
        "title": "测试报销单-客户现场打车",
        "reason": "赴客户现场技术支持往返交通",
        "existingInvoiceIds": [inv_id],
        "departmentId": "dept-tech",
        "departmentName": "技术部",
    },
)
show("3.智能提交", s, r)
assert s in (200, 201), r
rmb_id = r["id"]

s, r = call("GET", f"/api/reimbursements/{rmb_id}")
show("4.详情", s, {
    "status": r.get("status"),
    "steps": [(x["stepOrder"], x["approverId"], x["status"]) for x in r.get("approvalSteps", [])],
    "precheckConclusion": r.get("precheck", {}).get("conclusion") if r.get("precheck") else None,
    "invoices": [i["invoiceNumber"] for i in r.get("invoices", [])],
    "paymentRecords": len(r.get("paymentRecords", [])),
})
assert s == 200 and r["status"] == "pending", r

s, r = call("POST", f"/api/reimbursements/{rmb_id}/approve", {"comment": "同意，情况属实"})
show("5.审批通过", s, r)
assert s in (200, 201), r

s, r = call("POST", f"/api/finance/{rmb_id}/review-pass", {})
show("6.财务复核通过", s, r)
assert s in (200, 201), r

s, r = call("POST", f"/api/finance/{rmb_id}/mark-paid", {"paymentMethod": "银行转账", "paymentRef": "TXN-DEMO-001"})
show("7.确认打款", s, r)
assert s in (200, 201), r

s, r = call("GET", f"/api/reimbursements/{rmb_id}")
show("8.终态详情", s, {
    "status": r.get("status"),
    "paidAt": r.get("paidAt"),
    "finishedAt": r.get("finishedAt"),
    "payments": [(p["action"], p["paymentRef"]) for p in r.get("paymentRecords", [])],
})
assert r["status"] == "paid", r

s, r = call("GET", "/api/dashboard/stats")
show("9a.看板统计", s, r)
s, r = call("GET", "/api/dashboard/anomalies")
show("9b.异常预警", s, r)
s, r = call("GET", "/api/dashboard/nav-counts")
show("9c.导航计数", s, r)

s, r = call("POST", "/api/policy/ask", {"question": "出差住宿标准是多少？"})
show("10.政策问答", s, {"answer": (r.get("answer") or "")[:150], "sources": r.get("sources")})
assert s in (200, 201), r

s, r = call(
    "POST",
    "/api/reimbursements/smart-submit",
    {
        "title": "重复提交测试",
        "existingInvoiceIds": [inv_id],
        "departmentId": "dept-tech",
        "departmentName": "技术部",
    },
)
show("11.已占用发票再提交(期望409)", s, r)
assert s == 409, r

# 12. IDOR 负向验证：普通用户 B（仅 submitter）读他人发票列表/详情/重复检查应被隔离
def call_as(method: str, path: str, wu: dict, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        BASE + path,
        data=data,
        method=method,
        headers={
            "Content-Type": "application/json",
            "Cookie": f"suda-csrf-token={CSRF}",
            "X-Suda-Csrf-Token": CSRF,
            "x-larkgw-suda-webuser": json.dumps(wu, ensure_ascii=True),
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, {}


user_b = load_webuser()
user_b["user_id"] = "1871847235677299"  # 张景
user_b["roles"] = ["submitter"]
s, r = call_as("GET", "/api/invoices", user_b)
show("12a.IDOR-他人列表(期望0条或403)", s, (r.get("items") or [])[:1] if isinstance(r, dict) else r)
other_visible = isinstance(r, dict) and isinstance(r.get("items"), list) and len(r["items"]) > 0
s2, r2 = call_as("GET", f"/api/invoices/{inv_id}", user_b)
show("12b.IDOR-他人详情(期望403/404)", s2, r2 if not isinstance(r2, dict) else r2.get("error", {}).get("code"))
assert (s in (200, 403)) and not other_visible, r
assert s2 in (403, 404), r2

print("E2E_FLOW_TEST_PASS")
