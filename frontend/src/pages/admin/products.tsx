import { useState, useRef, useMemo } from "react";
import { 
  useListProducts, 
  useListCategories, 
  useCreateProduct, 
  useUpdateProduct, 
  useDeleteProduct,
  getListProductsQueryKey,
  getGetAdminStatsQueryKey
} from "@/lib/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { safeImageSrc, compressImage } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Search, Edit2, Trash2, Loader2, Upload, X, Image as ImageIcon, GripVertical, FileSpreadsheet, Eye, EyeOff } from "lucide-react";
import { BulkImportModal } from "@/components/admin/BulkImportModal";

async function uploadImageToStorage(file: File): Promise<string> {
  const compressed = await compressImage(file);
  const formData = new FormData();
  formData.append("file", compressed);
  const res = await fetch("/api/storage/uploads", {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(err.error ?? "فشل في رفع الصورة");
  }
  const { url } = await res.json() as { url: string };
  return url;
}

export default function AdminProducts() {
  const [search, setSearch] = useState("");
  // includeOutOfStock: لوحة الإدارة ترى كل المنتجات بما فيها غير المتوفرة (المتجر يخفيها)
  const { data: products, isLoading } = useListProducts({ includeOutOfStock: true } as any);
  const { data: categories } = useListCategories();
  
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const createMutation = useCreateProduct({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        toast({ title: "تم إضافة المنتج بنجاح" });
        setIsOpen(false);
      }
    }
  });
  
  const updateMutation = useUpdateProduct({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        toast({ title: "تم تعديل المنتج بنجاح" });
        setIsOpen(false);
      }
    }
  });

  const deleteMutation = useDeleteProduct({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        toast({ title: "تم حذف المنتج" });
      }
    }
  });

  // تبديل سريع لحالة التوفر (متوفر / نافد) من قائمة المنتجات
  // مسار مخصص PATCH /api/products/:id/stock يقبل { inStock } فقط،
  // وتُرسل جلسة المسؤول عبر كوكيز الجلسة (credentials: include)
  const toggleAvailability = (product: { id: number; nameAr: string; inStock: boolean }) => {
    fetch(`/api/products/${product.id}/stock`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ inStock: !product.inStock }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error ?? `HTTP ${res.status}`);
        }
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
        toast({
          title: !product.inStock
            ? `"${product.nameAr}" أصبح متوفراً ✓`
            : `"${product.nameAr}" أصبح نافداً — اختفى من المتجر`,
        });
      })
      .catch((err: Error) => {
        toast({ title: `تعذر تغيير حالة التوفر (${err.message})`, variant: "destructive" });
      });
  };

  const [isOpen, setIsOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadPreview, setUploadPreview] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);

  const handleFileSelect = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({ title: "يرجى اختيار صورة صالحة", variant: "destructive" });
      return;
    }
    setUploadPreview(URL.createObjectURL(file));
    setIsUploading(true);
    try {
      const url = await uploadImageToStorage(file);
      setFormData(prev => ({ ...prev, imageUrl: url }));
    } catch {
      toast({ title: "فشل في رفع الصورة", variant: "destructive" });
      setUploadPreview("");
    } finally {
      setIsUploading(false);
    }
  };

  const [formData, setFormData] = useState({
    nameAr: "",
    nameEn: "",
    descriptionAr: "",
    price: "",
    unit: "كيلو",
    categoryId: "",
    imageUrl: "",
    inStock: true,
    featured: false,
    soldByWeight: false,
    availableWeights: [] as number[],
    allowCustomWeight: false,
    availableFlavorsText: "",
  });

  const handleOpen = (product?: any) => {
    if (product) {
      setEditingId(product.id);
      setUploadPreview(product.imageUrl || "");
      setFormData({
        nameAr: product.nameAr,
        nameEn: product.nameEn,
        descriptionAr: product.descriptionAr || "",
        price: product.price.toString(),
        unit: product.unit,
        categoryId: product.categoryId.toString(),
        imageUrl: product.imageUrl || "",
        inStock: product.inStock,
        featured: product.featured || false,
        soldByWeight: product.soldByWeight,
        availableWeights: product.availableWeights || [],
        allowCustomWeight: product.allowCustomWeight || false,
        availableFlavorsText: (product.availableFlavors || []).join(", "),
      });
    } else {
      setEditingId(null);
      setUploadPreview("");
      setFormData({
        nameAr: "",
        nameEn: "",
        descriptionAr: "",
        price: "",
        unit: "كيلو",
        categoryId: categories?.[0]?.id.toString() || "",
        imageUrl: "",
        inStock: true,
        featured: false,
        soldByWeight: false,
        availableWeights: [],
        allowCustomWeight: false,
        availableFlavorsText: "",
      });
    }
    setIsOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const availableFlavors = formData.availableFlavorsText
      .split(",")
      .map(s => s.trim())
      .filter(Boolean);
    const data = {
      ...formData,
      price: Number(formData.price),
      categoryId: Number(formData.categoryId),
      availableFlavors: availableFlavors.length > 0 ? availableFlavors : null,
    };
    if (editingId) {
      updateMutation.mutate({ id: editingId, data });
    } else {
      createMutation.mutate({ data });
    }
  };

  const toggleWeight = (weight: number) => {
    setFormData(prev => ({
      ...prev,
      availableWeights: prev.availableWeights.includes(weight)
        ? prev.availableWeights.filter(w => w !== weight)
        : [...prev.availableWeights, weight].sort((a, b) => a - b)
    }));
  };

  const filteredProducts = products?.filter(p => p.nameAr.includes(search)) || [];

  // تجميع المنتجات حسب الفئة، مرتبة حسب sortOrder يلي راجع من السيرفر
  const groupedByCategory = useMemo(() => {
    const groups = new Map<number, { categoryName: string; items: typeof filteredProducts }>();
    for (const p of filteredProducts) {
      if (!groups.has(p.categoryId)) {
        groups.set(p.categoryId, { categoryName: p.categoryNameAr || "بدون فئة", items: [] });
      }
      groups.get(p.categoryId)!.items.push(p);
    }
    if (categories) {
      const ordered = new Map<number, { categoryName: string; items: typeof filteredProducts }>();
      for (const cat of categories) {
        if (groups.has(cat.id)) ordered.set(cat.id, groups.get(cat.id)!);
      }
      for (const [id, group] of groups) {
        if (!ordered.has(id)) ordered.set(id, group);
      }
      return ordered;
    }
    return groups;
  }, [filteredProducts, categories]);

  // حالة محلية لترتيب السحب والإفلات (منسوخة من groupedByCategory، تتحدث فورًا أثناء السحب)
  const [localOrder, setLocalOrder] = useState<Map<number, { categoryName: string; items: typeof filteredProducts }> | null>(null);
  const displayGroups = localOrder ?? groupedByCategory;

  const dragItem = useRef<{ categoryId: number; index: number } | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const handleDragStart = (categoryId: number, index: number) => {
    dragItem.current = { categoryId, index };
  };

  const handleDragOver = (e: React.DragEvent, categoryId: number, index: number) => {
    e.preventDefault();
    if (!dragItem.current || dragItem.current.categoryId !== categoryId) return;
    if (dragItem.current.index === index) return;

    const currentGroups = localOrder ?? new Map(groupedByCategory);
    const newGroups = new Map(currentGroups);
    const group = newGroups.get(categoryId);
    if (!group) return;

    const itemsCopy = [...group.items];
    const [moved] = itemsCopy.splice(dragItem.current.index, 1);
    itemsCopy.splice(index, 0, moved);

    newGroups.set(categoryId, { ...group, items: itemsCopy });
    dragItem.current.index = index;
    setLocalOrder(newGroups);
  };

  const handleDragEnd = async () => {
    const categoryId = dragItem.current?.categoryId;
    dragItem.current = null;
    if (categoryId == null || !localOrder) return;

    const group = localOrder.get(categoryId);
    if (!group) return;

    setIsSavingOrder(true);
    try {
      const items = group.items.map((p, idx) => ({ id: p.id, sortOrder: idx }));
      const res = await fetch("/api/products/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items }),
      });
      if (!res.ok) {
        toast({ title: "تعذر حفظ الترتيب الجديد", variant: "destructive" });
      } else {
        queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
      }
    } catch {
      toast({ title: "تعذر الاتصال بالسيرفر", variant: "destructive" });
    } finally {
      setIsSavingOrder(false);
      setLocalOrder(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-3xl font-black text-foreground">إدارة المنتجات</h1>
        <div className="flex gap-2">
          <Button onClick={() => setIsBulkImportOpen(true)} variant="outline" className="gap-2 font-bold">
            <FileSpreadsheet className="w-5 h-5" /> استيراد من ملف Excel
          </Button>
          <Button onClick={() => handleOpen()} className="gap-2 font-bold">
            <Plus className="w-5 h-5" /> إضافة منتج
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2 bg-card p-2 rounded-xl border border-border">
        <Search className="w-5 h-5 text-muted-foreground ml-2" />
        <Input 
          placeholder="ابحث عن منتج..." 
          className="border-0 shadow-none focus-visible:ring-0" 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <p className="text-xs text-muted-foreground -mt-2">
        اسحب المنتج من أيقونة ⠿ لترتيبه داخل نفس الفئة {isSavingOrder && "— جاري الحفظ..."}
      </p>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : displayGroups.size === 0 ? (
        <div className="text-center py-12 text-muted-foreground bg-card rounded-xl border border-border">
          لا توجد منتجات مطابقة
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(displayGroups.entries()).map(([categoryId, group]) => (
            <div key={categoryId} className="bg-card rounded-xl border border-border overflow-hidden">
              <div className="px-4 py-3 bg-muted/40 border-b border-border flex items-center justify-between">
                <h2 className="font-black text-base text-primary">{group.categoryName}</h2>
                <span className="text-xs text-muted-foreground font-medium">{group.items.length} منتج</span>
              </div>
              <div className="divide-y divide-border">
                {group.items.map((p, idx) => (
                  <div
                    key={p.id}
                    draggable={!search}
                    onDragStart={() => handleDragStart(categoryId, idx)}
                    onDragOver={(e) => handleDragOver(e, categoryId, idx)}
                    onDragEnd={handleDragEnd}
                    className="flex items-center gap-2 p-3 bg-card"
                  >
                    {!search && (
                      <div className="cursor-grab active:cursor-grabbing text-muted-foreground flex-shrink-0 touch-none">
                        <GripVertical className="w-4 h-4" />
                      </div>
                    )}
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        className={`w-12 h-12 rounded-lg object-cover flex-shrink-0 transition-opacity ${!p.inStock ? "opacity-40 grayscale" : ""}`}
                      />
                    ) : (
                      <div className={`w-12 h-12 bg-muted rounded-lg flex items-center justify-center text-[10px] text-muted-foreground flex-shrink-0 ${!p.inStock ? "opacity-40 grayscale" : ""}`}>صورة</div>
                    )}

                    <div className={`flex-1 min-w-0 transition-opacity ${!p.inStock ? "opacity-50" : ""}`}>
                      <div className="font-bold text-sm truncate">{p.nameAr}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {p.price.toLocaleString('ar-SY')} ل.س / {p.unit}
                      </div>
                      <div className="flex gap-1.5 mt-1.5">
                        {!p.inStock && (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4">غير متوفر — مخفي من المتجر</Badge>
                        )}
                        {p.featured && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">مميز</Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title={p.inStock ? "إخفاء من المتجر (نافد)" : "إظهار في المتجر (متوفر)"}
                        disabled={updateMutation.isPending}
                        onClick={() => toggleAvailability(p)}
                      >
                        {p.inStock ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4 text-muted-foreground" />}
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpen(p)}>
                        <Edit2 className="w-4 h-4 text-blue-500" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => {
                        if (confirm("هل أنت متأكد من الحذف؟")) {
                          deleteMutation.mutate({ id: p.id });
                        }
                      }}>
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "تعديل منتج" : "إضافة منتج جديد"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-6 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>الاسم (عربي)</Label>
                <Input required value={formData.nameAr} onChange={e => setFormData({...formData, nameAr: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>الاسم (إنكليزي)</Label>
                <Input required value={formData.nameEn} onChange={e => setFormData({...formData, nameEn: e.target.value})} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>الوصف (عربي)</Label>
              <Textarea value={formData.descriptionAr} onChange={e => setFormData({...formData, descriptionAr: e.target.value})} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>السعر (ل.س)</Label>
                <Input type="number" required value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>الوحدة</Label>
                <Select value={formData.unit} onValueChange={v => setFormData({...formData, unit: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="كيلو">كيلو</SelectItem>
                    <SelectItem value="قطعة">قطعة</SelectItem>
                    <SelectItem value="لتر">لتر</SelectItem>
                    <SelectItem value="علبة">علبة</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>الفئة</Label>
                <Select value={formData.categoryId} onValueChange={v => setFormData({...formData, categoryId: v})}>
                  <SelectTrigger><SelectValue placeholder="اختر فئة" /></SelectTrigger>
                  <SelectContent>
                    {categories?.map(c => (
                      <SelectItem key={c.id} value={c.id.toString()}>{c.nameAr}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>صورة المنتج</Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
                />
                {uploadPreview || formData.imageUrl ? (
                  <div className="relative w-full h-36 rounded-xl overflow-hidden border border-border bg-muted">
                    <img
                      src={safeImageSrc(uploadPreview || formData.imageUrl)}
                      alt="معاينة الصورة"
                      className="w-full h-full object-cover"
                    />
                    {isUploading && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 text-white animate-spin" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => { setUploadPreview(""); setFormData(p => ({ ...p, imageUrl: "" })); }}
                      className="absolute top-2 left-2 p-1 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute bottom-2 left-2 px-3 py-1.5 rounded-lg bg-black/60 text-white text-xs font-medium hover:bg-black/80 transition-colors flex items-center gap-1.5"
                    >
                      <Upload className="w-3 h-3" />
                      تغيير الصورة
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleFileSelect(f); }}
                    className="w-full h-36 rounded-xl border-2 border-dashed border-border hover:border-primary/50 bg-muted/30 hover:bg-muted/50 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                  >
                    <ImageIcon className="w-8 h-8 opacity-50" />
                    <span className="text-sm font-medium">اضغط لرفع الصورة أو اسحب وأفلت</span>
                    <span className="text-xs opacity-60">PNG، JPG، WebP (حد أقصى 10MB)</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>إضافة الطعمات/النكهات المتاحة</Label>
              <Input
                placeholder="مثال: توت, فريز, رمان"
                value={formData.availableFlavorsText}
                onChange={e => setFormData({...formData, availableFlavorsText: e.target.value})}
              />
              <p className="text-xs text-muted-foreground">افصل بين النكهات بفاصلة. اتركه فارغاً إذا لم يكن هناك نكهات.</p>
            </div>

            <div className="flex flex-col gap-4 bg-muted/30 p-4 rounded-xl border border-border">
              <div className="flex items-center justify-between">
                <Label className="font-bold">متوفر في المخزون</Label>
                <Switch checked={formData.inStock} onCheckedChange={c => setFormData({...formData, inStock: c})} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="font-bold">منتج مميز (يظهر في الرئيسية)</Label>
                <Switch checked={formData.featured} onCheckedChange={c => setFormData({...formData, featured: c})} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label className="font-bold">يباع بالوزن المحدد مسبقاً</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">يظهر أزرار الأوزان (250غ، 500غ، 1كغ...)</p>
                </div>
                <Switch checked={formData.soldByWeight} onCheckedChange={c => setFormData({...formData, soldByWeight: c})} />
              </div>
              
              {formData.soldByWeight && (
                <div className="pt-2 border-t border-border">
                  <Label className="block mb-2">الأوزان الجاهزة (غرام)</Label>
                  <div className="flex gap-4">
                    {[250, 500, 1000, 2000].map(w => (
                      <div key={w} className="flex items-center gap-2">
                        <Checkbox 
                          id={`w-${w}`} 
                          checked={formData.availableWeights.includes(w)}
                          onCheckedChange={() => toggleWeight(w)}
                        />
                        <Label htmlFor={`w-${w}`}>{w}</Label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <div>
                  <Label className="font-bold">السماح بإدخال وزن مخصص</Label>
                  <p className="text-xs text-muted-foreground mt-0.5">يظهر حقل نصي للعميل ليكتب الوزن بنفسه</p>
                </div>
                <Switch checked={formData.allowCustomWeight} onCheckedChange={c => setFormData({...formData, allowCustomWeight: c})} />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>إلغاء</Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {editingId ? "تعديل" : "إضافة"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAdminStatsQueryKey() });
        }}
      />
    </div>
  );
}
