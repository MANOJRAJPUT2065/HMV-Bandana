from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, get_current_user, page_params, paginate, require_roles, require_staff
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.core.timeutil import now_utc, today_ist
from app.models import CafeItem, CafeOrder, CafeOrderItem, User
from app.models.enums import CafeOrderStatus, Facility, Role
from app.schemas.cafe_library import (CafeItemIn, CafeItemOut, CafeItemUpdate, OrderIn, OrderOut, OrderStatusIn)
from app.schemas.common import Page
from app.services.notify import notify

router = APIRouter(prefix="/cafe", tags=["Cafe"])
cafe_staff = require_staff(Facility.CAFE)
MAX_ACTIVE = 2
ACTIVE = (CafeOrderStatus.PLACED, CafeOrderStatus.PREPARING, CafeOrderStatus.READY)
STAFF_FLOW = {
    CafeOrderStatus.PLACED: CafeOrderStatus.PREPARING,
    CafeOrderStatus.PREPARING: CafeOrderStatus.READY,
    CafeOrderStatus.READY: CafeOrderStatus.PICKED_UP,
}


@router.get("/menu", response_model=list[CafeItemOut])
def menu(available: bool | None = None, category: str | None = None, _: User = Depends(get_current_user),
         db: Session = Depends(get_db)):
    stmt = select(CafeItem).order_by(CafeItem.category, CafeItem.name)
    if available is not None:
        stmt = stmt.where(CafeItem.available.is_(available))
    if category:
        stmt = stmt.where(CafeItem.category == category)
    return db.scalars(stmt).all()


@router.post("/menu-items", response_model=CafeItemOut, status_code=201)
def add_item(body: CafeItemIn, _: User = Depends(cafe_staff), db: Session = Depends(get_db)):
    item = CafeItem(**body.model_dump())
    db.add(item)
    db.commit()
    return item


@router.patch("/menu-items/{item_id}", response_model=CafeItemOut)
def update_item(item_id: int, body: CafeItemUpdate, _: User = Depends(cafe_staff), db: Session = Depends(get_db)):
    item = db.get(CafeItem, item_id)
    if not item:
        raise not_found("Menu item")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(item, k, v)
    db.commit()
    return item


@router.post("/orders", response_model=OrderOut, status_code=201)
def place_order(body: OrderIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    active = db.scalar(select(func.count(CafeOrder.id)).where(CafeOrder.student_id == user.id,
                                                              CafeOrder.status.in_(ACTIVE))) or 0
    if active >= MAX_ACTIVE:
        raise conflict("MAX_ACTIVE_ORDERS", "You can have at most 2 active orders. Pick up or cancel one first.")
    qty: dict[int, int] = {}
    for line in body.items:
        qty[line.item_id] = qty.get(line.item_id, 0) + line.qty
    items = {i.id: i for i in db.scalars(select(CafeItem).where(CafeItem.id.in_(qty)))}
    for item_id in qty:
        item = items.get(item_id)
        if not item:
            raise bad_request("ITEM_NOT_FOUND", f"Menu item {item_id} does not exist.")
        if not item.available:
            raise bad_request("ITEM_UNAVAILABLE", f"Sorry, {item.name} is not available right now.",
                              {"items": f"{item.name} unavailable"})
    today = today_ist()
    token = (db.scalar(select(func.max(CafeOrder.token_number)).where(CafeOrder.order_date == today)) or 0) + 1
    order = CafeOrder(student_id=user.id, token_number=token, order_date=today, total=Decimal("0"))
    total = Decimal("0")
    for item_id, q in qty.items():
        it = items[item_id]
        order.items.append(CafeOrderItem(item_id=it.id, name=it.name, qty=q, unit_price=it.price))
        total += Decimal(str(it.price)) * q
    order.total = total
    db.add(order)
    db.commit()
    return order


@router.get("/orders", response_model=Page[OrderOut])
def list_orders(status: CafeOrderStatus | None = None, active: bool | None = None, today: bool = False,
                params: PageParams = Depends(page_params), user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    stmt = select(CafeOrder).order_by(CafeOrder.created_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(CafeOrder.student_id == user.id)
    elif not (user.role == Role.CHIEF_WARDEN or (user.role == Role.STAFF and user.facility == Facility.CAFE)):
        raise forbidden()
    if status:
        stmt = stmt.where(CafeOrder.status == status)
    if active:
        stmt = stmt.where(CafeOrder.status.in_(ACTIVE))
    if today:
        stmt = stmt.where(CafeOrder.order_date == today_ist())
    return paginate(db, stmt, params)


@router.patch("/orders/{order_id}/status", response_model=OrderOut)
def set_status(order_id: int, body: OrderStatusIn, user: User = Depends(get_current_user),
               db: Session = Depends(get_db)):
    order = db.get(CafeOrder, order_id)
    if not order:
        raise not_found("Order")
    if body.status == CafeOrderStatus.CANCELLED:
        if user.role != Role.STUDENT or order.student_id != user.id:
            raise forbidden("Only the student who placed the order can cancel it.")
        if order.status != CafeOrderStatus.PLACED:
            raise bad_request("INVALID_TRANSITION", "Orders can only be cancelled before preparation starts.")
    else:
        if not (user.role == Role.STAFF and user.facility == Facility.CAFE):
            raise forbidden("Only cafe staff can update order status.")
        if STAFF_FLOW.get(CafeOrderStatus(order.status)) != body.status:
            raise bad_request("INVALID_TRANSITION", f"Cannot move an order from {order.status} to {body.status}.")
    order.status, order.updated_at = body.status, now_utc()
    if user.id != order.student_id:
        label = "ready for pickup" if body.status == CafeOrderStatus.READY else body.status.replace("_", " ").lower()
        notify(db, [order.student_id], "CAFE_ORDER_STATUS", f"Order #{order.token_number} {label}", "",
               "cafe_order", order.id)
    db.commit()
    return order
