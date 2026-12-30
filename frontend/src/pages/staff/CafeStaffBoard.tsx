import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { CafeMenuItem, CafeOrder, CafeOrderStatus, Id, ListResponse } from "@/lib/types";
import { formatInr } from "@/lib/format";
import { formatEnum } from "@/lib/utils";
import { ErrorState, LoadingState, PageHeader } from "@/components/StateViews";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-controls";

const COLUMNS: { status: CafeOrderStatus; label: string; next?: CafeOrderStatus; nextLabel?: string }[] = [
  { status: "PLACED", label: "Placed", next: "PREPARING", nextLabel: "Start Preparing" },
  { status: "PREPARING", label: "Preparing", next: "READY", nextLabel: "Mark Ready" },
  { status: "READY", label: "Ready for Pickup", next: "PICKED_UP", nextLabel: "Picked Up" },
];

export function CafeStaffBoard() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Snacks");
  const [price, setPrice] = useState("40");

  const ordersQuery = useQuery({
    queryKey: ["cafe-orders", "staff"],
    queryFn: () => api.get<ListResponse<CafeOrder>>("/cafe/orders", {
        active: true,
        today: true,
        page: 1,
        page_size: 100,
      }),
    refetchInterval: 10000,
  });

  const menuQuery = useQuery({
    queryKey: ["cafe-menu"],
    queryFn: () => api.get<CafeMenuItem[]>("/cafe/menu"),
  });

  const move = useMutation({
    mutationFn: (p: { id: Id; status: CafeOrderStatus }) =>
      api.patch(`/cafe/orders/${p.id}/status`, { status: p.status }),
    onSuccess: () => {
      toast.success("Order status updated.");
      void qc.invalidateQueries({ queryKey: ["cafe-orders"] });
    },
  });

  const toggleItem = useMutation({
    mutationFn: (item: CafeMenuItem) =>
      api.patch(`/cafe/menu-items/${item.id}`, { available: !item.available }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["cafe-menu"] });
    },
  });

  const addItem = useMutation({
    mutationFn: () =>
      api.post("/cafe/menu-items", {
        name: name.trim(),
        category: category.trim(),
        price: Number(price),
        is_veg: true,
        available: true,
        description: "",
      }),
    onSuccess: () => {
      toast.success("Menu item added.");
      setName("");
      void qc.invalidateQueries({ queryKey: ["cafe-menu"] });
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Cafe Order Queue" subtitle="Live kanban — auto-refreshes every 10 seconds." />

      {ordersQuery.isLoading && <LoadingState />}
      {ordersQuery.isError && <ErrorState onRetry={() => ordersQuery.refetch()} />}
      {ordersQuery.data && (
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUMNS.map((col) => {
            const list = ordersQuery.data!.items.filter((o) => o.status === col.status);
            return (
              <Card key={col.status} className="bg-warm-subtle/50 p-3">
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold text-plum">{col.label}</h2>
                  <Badge variant="plum">{list.length}</Badge>
                </div>
                <div className="space-y-2.5">
                  {list.map((o) => (
                    <Card key={o.id} className="p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-plum">Token #{o.token_number}</span>
                        <span className="font-bold">{formatInr(o.total)}</span>
                      </div>
                      <p className="text-xs text-warm-muted">{o.student.full_name}
                        {o.student.roll_no ? ` (${o.student.roll_no})` : ""}</p>
                      <p className="mt-1 text-xs">
                        {o.items.map((i) => `${i.name || "Item"} × ${i.qty}`).join(", ")}
                      </p>
                      {col.next && (
                        <Button
                          size="sm"
                          variant="teal"
                          className="mt-2.5 w-full"
                          loading={move.isPending}
                          onClick={() => move.mutate({ id: o.id, status: col.next! })}
                        >
                          {col.nextLabel}
                        </Button>
                      )}
                    </Card>
                  ))}
                  {list.length === 0 && (
                    <p className="py-6 text-center text-xs text-warm-muted">
                      No {formatEnum(col.status).toLowerCase()} orders
                    </p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Menu &amp; Availability</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <Label htmlFor="ci-name">Item name</Label>
              <Input id="ci-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ci-cat">Category</Label>
              <Input id="ci-cat" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ci-price">Price (₹)</Label>
              <Input id="ci-price" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button
                className="w-full"
                disabled={name.trim().length < 2 || !(Number(price) > 0)}
                loading={addItem.isPending}
                onClick={() => addItem.mutate()}
              >
                Add Item
              </Button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(menuQuery.data || []).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-warm-border p-3 text-sm"
              >
                <div>
                  <p className="font-bold">{item.name}</p>
                  <p className="text-xs text-warm-muted">
                    {item.category} · {formatInr(item.price)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={item.available ? "teal" : "outline"}
                  onClick={() => toggleItem.mutate(item)}
                >
                  {item.available ? "Available" : "Off"}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
