import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { CafeMenuItem, CafeOrder, ListResponse } from "@/lib/types";
import { formatCurrency, formatDateTime, formatEnum } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge, statusVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function CafePage() {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const qc = useQueryClient();

  const menuQuery = useQuery({
    queryKey: ["cafe-menu"],
    queryFn: async () => {
      const res = await api.get<CafeMenuItem[] | ListResponse<CafeMenuItem>>("/cafe/menu");
      return Array.isArray(res) ? res : res.items || [];
    },
  });

  const ordersQuery = useQuery({
    queryKey: ["cafe-orders", "mine"],
    queryFn: () =>
      api.get<ListResponse<CafeOrder>>("/cafe/orders", { page: 1, page_size: 20 }),
    refetchInterval: 15000,
  });

  const placeOrder = useMutation({
    mutationFn: () => {
      const items = Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([item_id, qty]) => ({ item_id, qty }));
      return api.post<CafeOrder>("/cafe/orders", { items });
    },
    onSuccess: (order) => {
      toast.success(`Order placed! Pickup token: #${order.token_number}`);
      setCart({});
      void qc.invalidateQueries({ queryKey: ["cafe-orders"] });
    },
  });

  const cancelOrder = useMutation({
    mutationFn: (id: string) =>
      api.patch(`/cafe/orders/${id}/status`, { status: "CANCELLED" }),
    onSuccess: () => {
      toast.success("Order cancelled.");
      setCancelOrderId(null);
      void qc.invalidateQueries({ queryKey: ["cafe-orders"] });
    },
  });

  const menu = menuQuery.data || [];
  const total = menu.reduce((sum, item) => sum + (cart[item.id] || 0) * item.price, 0);
  const itemCount = Object.values(cart).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hostel Cafe"
        subtitle="Pre-order for counter pickup — pay at the counter. Max 2 active orders."
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {menuQuery.isLoading && <LoadingState />}
          {menuQuery.isError && <ErrorState onRetry={() => menuQuery.refetch()} />}
          {menuQuery.data && menu.length === 0 && <EmptyState title="No menu items available" />}
          {menu.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {menu.map((item) => {
                const qty = cart[item.id] || 0;
                return (
                  <Card key={item.id} className="flex flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-block h-3 w-3 rounded-sm border ${
                                item.is_veg
                                  ? "border-emerald-700 bg-emerald-600"
                                  : "border-red-700 bg-red-600"
                              }`}
                              title={item.is_veg ? "Veg" : "Non-veg"}
                            />
                            <h3 className="font-bold">{item.name}</h3>
                          </div>
                          <p className="text-xs text-warm-muted">{item.category}</p>
                        </div>
                        <span className="font-bold text-plum">{formatCurrency(item.price)}</span>
                      </div>
                      {item.description && (
                        <p className="mt-1 text-xs text-warm-muted">{item.description}</p>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      {!item.available ? (
                        <Badge variant="danger">Unavailable</Badge>
                      ) : qty > 0 ? (
                        <div className="flex items-center gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            aria-label={`Remove one ${item.name}`}
                            onClick={() =>
                              setCart((p) => ({ ...p, [item.id]: Math.max(0, qty - 1) }))
                            }
                          >
                            <Minus className="h-4 w-4" />
                          </Button>
                          <span className="w-6 text-center font-bold">{qty}</span>
                          <Button
                            size="icon"
                            variant="teal"
                            aria-label={`Add one ${item.name}`}
                            onClick={() => setCart((p) => ({ ...p, [item.id]: qty + 1 }))}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="soft"
                          onClick={() => setCart((p) => ({ ...p, [item.id]: 1 }))}
                        >
                          Add
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Cart */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-plum" />
              Your Cart ({itemCount})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {itemCount === 0 ? (
              <p className="text-sm text-warm-muted">Add items from the menu to pre-order.</p>
            ) : (
              <>
                <ul className="space-y-2 text-sm">
                  {menu
                    .filter((m) => (cart[m.id] || 0) > 0)
                    .map((m) => (
                      <li key={m.id} className="flex justify-between">
                        <span>
                          {m.name} × {cart[m.id]}
                        </span>
                        <span className="font-semibold">
                          {formatCurrency(m.price * (cart[m.id] || 0))}
                        </span>
                      </li>
                    ))}
                </ul>
                <div className="flex justify-between border-t border-warm-border pt-2 font-bold">
                  <span>Pay at counter</span>
                  <span className="text-plum">{formatCurrency(total)}</span>
                </div>
                <Button
                  className="w-full"
                  loading={placeOrder.isPending}
                  onClick={() => placeOrder.mutate()}
                >
                  Place Pickup Order
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Orders */}
      <div>
        <h2 className="mb-3 text-lg font-bold">My Orders</h2>
        {ordersQuery.isLoading && <LoadingState />}
        {ordersQuery.isError && <ErrorState onRetry={() => ordersQuery.refetch()} />}
        {ordersQuery.data && ordersQuery.data.items.length === 0 && (
          <EmptyState title="No cafe orders yet" />
        )}
        {ordersQuery.data && ordersQuery.data.items.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {ordersQuery.data.items.map((o) => (
              <Card key={o.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-extrabold text-plum">
                        Token #{o.token_number}
                      </span>
                      <Badge variant={statusVariant(o.status)}>{formatEnum(o.status)}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-warm-muted">{formatDateTime(o.created_at)}</p>
                  </div>
                  <span className="font-bold">{formatCurrency(o.total_amount)}</span>
                </div>
                <p className="mt-2 text-xs text-warm-muted">
                  {o.items.map((i) => `${i.name || "Item"} × ${i.qty}`).join(", ")}
                </p>
                {o.status === "PLACED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-3"
                    onClick={() => setCancelOrderId(o.id)}
                  >
                    Cancel order
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(cancelOrderId)}
        title="Cancel this cafe order?"
        description="Orders can only be cancelled before preparation starts."
        confirmLabel="Cancel order"
        loading={cancelOrder.isPending}
        onCancel={() => setCancelOrderId(null)}
        onConfirm={() => cancelOrderId && cancelOrder.mutate(cancelOrderId)}
      />
    </div>
  );
}
