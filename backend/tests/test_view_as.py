"""«Смотреть как»: админ открывает кабинет другой роли и возвращается в свой."""
from tests.conftest import register, uid


def test_view_as_user_and_back(admin):
    st = register(name=f"Ученик {uid()}")
    sid = st.ok("GET", "/api/auth/me")["id"]
    me = admin.ok("GET", "/api/auth/me")
    assert me["role"] == "admin" and me["impersonator"] is None

    u = admin.ok("POST", "/api/auth/view-as", json={"user_id": sid})
    assert u["id"] == sid and u["impersonator"] == me["name"]
    now = admin.ok("GET", "/api/auth/me")
    assert now["id"] == sid and now["role"] == "student" and now["impersonator"] == me["name"]
    admin.ok("GET", "/api/school/users", 403)  # в режиме просмотра — права выбранного пользователя

    # переключение роли прямо из режима просмотра
    t = admin.ok("POST", "/api/auth/view-as", json={"role": "student"})
    assert t["role"] == "student" and t["impersonator"] == me["name"]

    back = admin.ok("POST", "/api/auth/view-as/stop")
    assert back["id"] == me["id"]
    assert admin.ok("GET", "/api/auth/me")["impersonator"] is None
    admin.ok("GET", "/api/school/users")

    audit = admin.ok("GET", "/api/admin/audit")
    assert any(a["action"] == "auth.view_as" for a in audit)


def test_view_as_only_for_admin(admin):
    st = register()
    other = register()
    oid = other.ok("GET", "/api/auth/me")["id"]
    st.ok("POST", "/api/auth/view-as", 403, json={"user_id": oid})
    st.ok("POST", "/api/auth/view-as/stop", 403)
    # нельзя «смотреть как» другого админа
    aid = admin.ok("GET", "/api/auth/me")["id"]
    admin.ok("POST", "/api/auth/view-as", 400, json={"user_id": aid})
