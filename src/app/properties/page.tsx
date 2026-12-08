'use client';

import React, { useState, useEffect, useMemo, Suspense, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { Building, Project, ProjectStatus, ProjectType, PROJECT_TYPES, PropertyUnit, UnitType } from '@/lib/types/crm';
import { crmService } from '@/lib/crm-service';
import { PROPERTY_CATEGORIES, CATEGORY_META, PropertyCategory, categoryForProjectType } from '@/lib/property-category';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BookingModal } from '@/components/bookings/BookingModal';
import { ConcurrencyTestModal } from '@/components/properties/ConcurrencyTestModal';
import { StackingPlan } from '@/components/properties/StackingPlan';
import { PlotGrid } from '@/components/properties/PlotGrid';
import { UnitCard } from '@/components/properties/UnitCard';
import { UnitDetailPanel } from '@/components/properties/UnitDetailPanel';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/common/EmptyState';
import { KpiRowSkeleton, CardGridSkeleton } from '@/components/common/MotionPrimitives';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  Zap,
  Filter,
  MapPin,
  Plus,
  Pencil,
  Building2,
} from 'lucide-react';

// A sensible default property/unit type per category, used when switching
// tabs and opening the Add Property / Add Unit modals.
const DEFAULT_PROJECT_TYPE: Record<PropertyCategory, ProjectType> = {
  apartment: 'Apartment',
  villa: 'Villa',
  plot: 'Plot',
  commercial: 'Commercial',
  resale: 'Resale House',
};
const DEFAULT_UNIT_TYPE: Record<PropertyCategory, UnitType> = {
  apartment: '2BHK',
  villa: 'Villa',
  plot: 'Plot',
  commercial: 'Plot',
  resale: 'Resale',
};

function PropertiesContent() {
  const searchParams = useSearchParams();
  const [projects, setProjects] = useState<(Project & { building_count: number; unit_count: number })[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [units, setUnits] = useState<PropertyUnit[]>([]);
  const [activeCategory, setActiveCategory] = useState<PropertyCategory>('apartment');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Available' | 'Booked'>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [selectedUnitForDetail, setSelectedUnitForDetail] = useState<PropertyUnit | null>(null);
  const [isAddPropertyModalOpen, setIsAddPropertyModalOpen] = useState(false);
  const [propertyName, setPropertyName] = useState('');
  const [propertyLocation, setPropertyLocation] = useState('');
  const [propertyCity, setPropertyCity] = useState('');
  const [propertyStatus, setPropertyStatus] = useState<ProjectStatus>('Under Construction');
  const [propertyType, setPropertyType] = useState<ProjectType>('Apartment');
  const [propertyNotes, setPropertyNotes] = useState('');
  const [propertyBuildingName, setPropertyBuildingName] = useState('');
  const [propertyTotalFloors, setPropertyTotalFloors] = useState('');
  const [isCreatingProperty, setIsCreatingProperty] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [isAddUnitModalOpen, setIsAddUnitModalOpen] = useState(false);
  const [addProjectId, setAddProjectId] = useState('');
  const [addBuildingId, setAddBuildingId] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [unitType, setUnitType] = useState<UnitType>('2BHK');
  const [unitFloor, setUnitFloor] = useState('');
  const [unitArea, setUnitArea] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [isCreatingUnit, setIsCreatingUnit] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);

  // Modals
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedUnitForBooking, setSelectedUnitForBooking] = useState<PropertyUnit | null>(null);
  const [isConcurrencyModalOpen, setIsConcurrencyModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (searchParams.get('testConcurrency') === 'true') {
      void Promise.resolve().then(() => setIsConcurrencyModalOpen(true));
    }
  }, [searchParams]);

  const loadProperties = useCallback(async () => {
    const [pList, bList, uList] = await Promise.all([
      crmService.getProjects(),
      crmService.getBuildings(),
      crmService.getUnits({
        projectId: selectedProjectId,
        status: statusFilter,
        type: typeFilter,
      }),
    ]);
    setProjects(pList);
    setBuildings(bList);
    setUnits(uList);
    setIsLoading(false);
  }, [selectedProjectId, statusFilter, typeFilter]);

  useEffect(() => {
    void Promise.resolve().then(loadProperties);
  }, [loadProperties]);

  // Switching category: the project/unit filters below belonged to the old
  // category's projects, so reset them rather than silently show nothing.
  const handleCategoryChange = (category: PropertyCategory) => {
    setActiveCategory(category);
    setSelectedProjectId('All');
    setTypeFilter('All');
    setSelectedUnitForDetail(null);
  };

  const categorizedProjects = useMemo(() => {
    const map: Record<PropertyCategory, typeof projects> = {
      apartment: [], villa: [], plot: [], commercial: [], resale: [],
    };
    for (const p of projects) {
      map[categoryForProjectType(p.property_type)].push(p);
    }
    return map;
  }, [projects]);

  const categoryProjects = categorizedProjects[activeCategory];
  const categoryProjectIds = useMemo(() => new Set(categoryProjects.map((p) => p.id)), [categoryProjects]);
  const categoryBuildings = useMemo(
    () => buildings.filter((b) => categoryProjectIds.has(b.project_id)),
    [buildings, categoryProjectIds]
  );
  const categoryBuildingIds = useMemo(() => new Set(categoryBuildings.map((b) => b.id)), [categoryBuildings]);
  const categoryUnits = useMemo(
    () => units.filter((u) => categoryBuildingIds.has(u.building_id)),
    [units, categoryBuildingIds]
  );

  const handleBookUnit = (unit: PropertyUnit) => {
    setSelectedUnitForBooking(unit);
    setIsBookingModalOpen(true);
  };

  const getProjectName = (projectId: string) =>
    projectId === 'All' ? 'All Projects' : projects.find((project) => project.id === projectId)?.name || 'All Projects';

  const resetAddUnitForm = (category: PropertyCategory = activeCategory) => {
    setUnitNumber('');
    setUnitType(DEFAULT_UNIT_TYPE[category]);
    setUnitFloor('');
    setUnitArea('');
    setUnitPrice('');
  };

  const resetAddPropertyForm = (category: PropertyCategory = activeCategory) => {
    setPropertyName('');
    setPropertyLocation('');
    setPropertyCity('');
    setPropertyStatus('Under Construction');
    setPropertyType(DEFAULT_PROJECT_TYPE[category]);
    setPropertyNotes('');
    setPropertyBuildingName('');
    setPropertyTotalFloors('');
  };

  const handleCreateProperty = async (event: React.FormEvent) => {
    event.preventDefault();
    const totalFloors = Number(propertyTotalFloors);
    const isEditing = Boolean(editingProjectId);

    if (
      !propertyName.trim() ||
      !propertyLocation.trim() ||
      !propertyCity.trim() ||
      (!isEditing && (!propertyBuildingName.trim() || totalFloors <= 0))
    ) {
      toast.error('Please enter valid property details.');
      return;
    }

    setIsCreatingProperty(true);
    try {
      if (isEditing && editingProjectId) {
        await crmService.updateProject(editingProjectId, {
          name: propertyName.trim(),
          location: propertyLocation.trim(),
          city: propertyCity.trim(),
          status: propertyStatus,
          propertyType,
          notes: propertyNotes,
        });

        // Keep the first tower / phase in sync when it was filled in
        const firstBuilding = buildings.find((building) => building.project_id === editingProjectId);
        if (firstBuilding && propertyBuildingName.trim() && totalFloors > 0) {
          await crmService.updateBuilding(firstBuilding.id, {
            name: propertyBuildingName.trim(),
            totalFloors,
          });
        }

        toast.success('Property updated successfully.');
      } else {
        await crmService.createProject({
          name: propertyName.trim(),
          location: propertyLocation.trim(),
          city: propertyCity.trim(),
          status: propertyStatus,
          propertyType,
          notes: propertyNotes,
          buildingName: propertyBuildingName.trim(),
          totalFloors,
        });
        toast.success('Property added successfully.');
      }

      setIsAddPropertyModalOpen(false);
      setEditingProjectId(null);
      resetAddPropertyForm();
      await loadProperties();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save property.';
      toast.error(message);
    } finally {
      setIsCreatingProperty(false);
    }
  };

  const openAddPropertyModal = () => {
    setEditingProjectId(null);
    resetAddPropertyForm();
    setIsAddPropertyModalOpen(true);
  };

  const openEditPropertyModal = (project: Project) => {
    setEditingProjectId(project.id);
    setPropertyName(project.name);
    setPropertyLocation(project.location);
    setPropertyCity(project.city || '');
    setPropertyStatus(project.status);
    setPropertyType(project.property_type || 'Apartment');
    setPropertyNotes(project.description || '');
    const firstBuilding = buildings.find((building) => building.project_id === project.id);
    setPropertyBuildingName(firstBuilding?.name || '');
    setPropertyTotalFloors(firstBuilding ? String(firstBuilding.total_floors) : '');
    setIsAddPropertyModalOpen(true);
  };

  const openAddUnitModal = () => {
    const initialProjectId =
      selectedProjectId !== 'All' ? selectedProjectId : categoryProjects[0]?.id || projects[0]?.id || '';
    const firstBuilding = buildings.find((building) => building.project_id === initialProjectId) || buildings[0];
    setEditingUnitId(null);
    setAddProjectId(initialProjectId || firstBuilding?.project_id || '');
    setAddBuildingId(firstBuilding?.id || '');
    resetAddUnitForm();
    setIsAddUnitModalOpen(true);
  };

  const openEditUnitModal = (unit: PropertyUnit) => {
    const building = buildings.find((item) => item.id === unit.building_id);
    setEditingUnitId(unit.id);
    setAddProjectId(building?.project_id || '');
    setAddBuildingId(unit.building_id);
    setUnitNumber(unit.unit_number);
    setUnitType(unit.type);
    setUnitFloor(String(unit.floor));
    setUnitArea(String(unit.area_sqft));
    setUnitPrice(String(unit.price));
    setIsAddUnitModalOpen(true);
  };

  const handleAddProjectChange = (projectId: string) => {
    setAddProjectId(projectId);
    setAddBuildingId(buildings.find((building) => building.project_id === projectId)?.id || '');
  };

  const handleCreateUnit = async (event: React.FormEvent) => {
    event.preventDefault();
    const floor = Number(unitFloor) || 1;
    const area = Number(unitArea);
    const price = Number(unitPrice);
    const isEditing = Boolean(editingUnitId);

    if ((!isEditing && !addBuildingId) || !unitNumber.trim() || area <= 0 || price <= 0) {
      toast.error('Please enter valid unit details.');
      return;
    }

    setIsCreatingUnit(true);
    try {
      if (isEditing && editingUnitId) {
        await crmService.updateUnit(editingUnitId, {
          unit_number: unitNumber.trim(),
          type: unitType,
          floor,
          area_sqft: area,
          price,
        });
        toast.success('Unit updated successfully.');
      } else {
        await crmService.createUnit({
          building_id: addBuildingId,
          unit_number: unitNumber.trim(),
          type: unitType,
          floor,
          area_sqft: area,
          price,
        });
        toast.success('Unit added successfully.');
      }
      setIsAddUnitModalOpen(false);
      setEditingUnitId(null);
      resetAddUnitForm();
      await loadProperties();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save unit.';
      toast.error(message);
    } finally {
      setIsCreatingUnit(false);
    }
  };

  const availableCount = categoryUnits.filter((u) => u.status === 'Available').length;
  const bookedCount = categoryUnits.filter((u) => u.status === 'Booked').length;
  const addUnitBuildings = buildings.filter((building) => building.project_id === addProjectId);
  const isPlotLike = activeCategory === 'plot' || activeCategory === 'commercial';
  const hasFloors = activeCategory === 'apartment';

  const inventoryActions = (
    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto">
      <Button
        onClick={openAddPropertyModal}
        variant="outline"
        size="sm"
        className="h-9 rounded-full border-border bg-card px-4 font-semibold text-xs flex-1 sm:flex-none items-center justify-center gap-1.5 shadow-2xs flex whitespace-nowrap"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Property
      </Button>
      <Button
        onClick={openAddUnitModal}
        size="sm"
        className="h-9 rounded-full bg-primary text-primary-foreground px-4 font-semibold text-xs flex-1 sm:flex-none items-center justify-center gap-1.5 shadow-2xs flex whitespace-nowrap"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Unit
      </Button>
    </div>
  );

  const headerActions = (
    <Button
      onClick={() => setIsConcurrencyModalOpen(true)}
      variant="outline"
      size="sm"
      className="h-9 rounded-full border-border bg-card text-foreground hover:bg-muted font-semibold text-xs hidden md:flex items-center gap-1.5 shadow-2xs whitespace-nowrap"
    >
      <Zap className="h-3.5 w-3.5 text-foreground" />
      Simulate Concurrency Collision
    </Button>
  );

  if (isLoading) {
    return (
      <DashboardShell title="Inventory & Units">
        <div className="space-y-5 sm:space-y-6">
          <KpiRowSkeleton count={3} />
          <CardGridSkeleton count={8} />
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      title="Inventory & Units"
      actionButton={headerActions}
    >
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Property Inventory
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Apartments, villas, plots, commercial and resale — each shown the way it actually sells.
            </p>
          </div>
          {inventoryActions}
        </div>

        {/* Property Category Tabs */}
        <div className="flex items-center gap-1.5 flex-wrap bg-card shadow-card rounded-2xl p-2">
          {PROPERTY_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const Icon = meta.icon;
            const count = categorizedProjects[cat].length;
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="propertyCategoryPill"
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 shadow-xs"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />
                  {meta.label}
                  <span className={active ? 'text-white/80' : 'text-muted-foreground/70'}>({count})</span>
                </span>
              </button>
            );
          })}
        </div>

        {categoryProjects.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card">
            <EmptyState
              icon={CATEGORY_META[activeCategory].icon}
              title={`No ${CATEGORY_META[activeCategory].label.toLowerCase()} yet`}
              description={`Add a property under this category to start tracking its ${isPlotLike ? 'plots' : 'units'}.`}
              action={
                <Button size="sm" onClick={openAddPropertyModal} className="h-8 text-xs">
                  <Plus className="h-3.5 w-3.5" />
                  Add Property
                </Button>
              }
            />
          </div>
        ) : (
          <>
            {/* Master Projects Grid (filtered to the active category) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {categoryProjects.map((proj) => {
                const isSelected = selectedProjectId === proj.id;
                return (
                  <div
                    key={proj.id}
                    onClick={() => setSelectedProjectId(isSelected ? 'All' : proj.id)}
                    className={`group relative overflow-hidden rounded-2xl border p-5 transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? 'border-foreground bg-card shadow-sm'
                        : 'border-border/70 bg-card hover:border-foreground/20 hover:shadow-2xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-foreground group-hover:text-primary transition truncate">
                          {proj.name}
                        </h3>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                          <MapPin className="h-3 w-3" />
                          <span>{proj.location}, {proj.city}</span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${
                            proj.status === 'Ready to Move'
                              ? 'border-border bg-background text-foreground'
                              : 'border-border bg-muted text-foreground'
                          }`}
                        >
                          {proj.status}
                        </Badge>
                        {proj.property_type && (
                          <Badge variant="info" className="text-[10px]">
                            {proj.property_type}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {proj.description && (
                      <p className="mt-2 text-[11px] text-muted-foreground line-clamp-2" title={proj.description}>
                        {proj.description}
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        <span>{proj.building_count} {isPlotLike ? 'Blocks' : 'Towers/Phases'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          {proj.unit_count} {isPlotLike ? 'Plots' : 'Units'}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={(event) => {
                            event.stopPropagation();
                            openEditPropertyModal(proj);
                          }}
                          className="h-7 px-2 text-[11px] rounded-full border-border bg-background hover:bg-muted flex items-center gap-1"
                          title="Edit property details"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col gap-3 bg-card p-3 rounded-2xl shadow-card xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap w-full xl:w-auto">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-semibold uppercase tracking-wider shrink-0 w-full sm:w-auto">
                  <Filter className="h-3.5 w-3.5" />
                  <span>Filters:</span>
                </div>

                <Select value={selectedProjectId} onValueChange={(val) => val && setSelectedProjectId(val)}>
                  <SelectTrigger className="flex-1 sm:flex-none sm:w-[180px] text-xs h-9 rounded-full bg-muted/40 border-transparent min-w-0">
                    <span className="truncate text-left">{getProjectName(selectedProjectId)}</span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Projects</SelectItem>
                    {categoryProjects.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-xs">
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={statusFilter}
                  onValueChange={(val) => val && setStatusFilter(val as 'All' | 'Available' | 'Booked')}
                >
                  <SelectTrigger className="flex-1 sm:flex-none sm:w-[140px] text-xs h-9 rounded-full bg-muted/40 border-transparent min-w-0">
                    <span className="truncate text-left">
                      {statusFilter === 'All' ? 'All Status' : statusFilter}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Status</SelectItem>
                    <SelectItem value="Available">Available</SelectItem>
                    <SelectItem value="Booked">Booked</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={typeFilter} onValueChange={(val) => val && setTypeFilter(val)}>
                  <SelectTrigger className="flex-1 sm:flex-none sm:w-[130px] text-xs h-9 rounded-full bg-muted/40 border-transparent min-w-0">
                    <span className="truncate text-left">
                      {typeFilter === 'All' ? 'All Types' : typeFilter}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Types</SelectItem>
                    {(isPlotLike
                      ? ['Plot']
                      : activeCategory === 'villa'
                        ? ['Villa']
                        : activeCategory === 'resale'
                          ? ['Resale']
                          : ['1BHK', '2BHK', '3BHK', '4BHK', 'Penthouse', 'Studio']
                    ).map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 text-xs flex-wrap sm:flex-nowrap">
                <span className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-background text-foreground border border-border font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground" />
                  {availableCount} Available
                </span>
                <span className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-muted text-muted-foreground border border-border font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                  {bookedCount} Booked
                </span>
              </div>
            </div>

            {selectedUnitForDetail && (
              <UnitDetailPanel
                unit={selectedUnitForDetail}
                onClose={() => setSelectedUnitForDetail(null)}
                onEdit={openEditUnitModal}
                onBook={handleBookUnit}
              />
            )}

            {/* Inventory view — shaped to how this category actually sells */}
            {categoryUnits.length === 0 ? (
              <div className="rounded-lg border border-border bg-card">
                <EmptyState
                  icon={Building2}
                  title="No property units found"
                  description="No units match the current filter parameters. Try broadening your search."
                />
              </div>
            ) : hasFloors ? (
              <StackingPlan
                buildings={categoryBuildings}
                units={categoryUnits}
                selectedUnitId={selectedUnitForDetail?.id}
                onSelectUnit={setSelectedUnitForDetail}
              />
            ) : isPlotLike ? (
              <PlotGrid
                buildings={categoryBuildings}
                units={categoryUnits}
                selectedUnitId={selectedUnitForDetail?.id}
                onSelectUnit={setSelectedUnitForDetail}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {categoryUnits.map((unit) => (
                  <UnitCard key={unit.id} unit={unit} onEdit={openEditUnitModal} onBook={handleBookUnit} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Booking Modal */}
      <BookingModal
        isOpen={isBookingModalOpen}
        onClose={() => {
          setIsBookingModalOpen(false);
          setSelectedUnitForBooking(null);
        }}
        defaultUnitId={selectedUnitForBooking?.id}
        onBookingSuccess={() => loadProperties()}
      />

      {/* Concurrency Simulator Modal */}
      <ConcurrencyTestModal
        isOpen={isConcurrencyModalOpen}
        onClose={() => setIsConcurrencyModalOpen(false)}
        onFinished={() => loadProperties()}
      />

      <Dialog
        open={isAddPropertyModalOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddPropertyModalOpen(false);
            setEditingProjectId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[640px] w-[calc(100vw-2rem)] max-h-[92dvh] overflow-y-auto sm:max-h-none sm:overflow-y-visible p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{editingProjectId ? 'Edit Property' : 'Add Property'}</DialogTitle>
            <DialogDescription>
              {editingProjectId
                ? 'Fix any wrong details — the property card and client-facing info update immediately.'
                : 'Create a new project card with its type, notes and first tower, block or phase.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateProperty} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="propertyName" className="text-xs">Property Name</Label>
                <Input
                  id="propertyName"
                  className="h-10"
                  value={propertyName}
                  onChange={(event) => setPropertyName(event.target.value)}
                  placeholder="Emerald Eco Villas"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Property Type</Label>
                <Select
                  value={propertyType}
                  onValueChange={(val) => val && setPropertyType(val as ProjectType)}
                >
                  <SelectTrigger size="lg" className="w-full bg-muted/30">
                    <span className="truncate text-left">{propertyType}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Status</Label>
                <Select
                  value={propertyStatus}
                  onValueChange={(val) => val && setPropertyStatus(val as ProjectStatus)}
                >
                  <SelectTrigger size="lg" className="w-full bg-muted/30">
                    <span className="truncate text-left">{propertyStatus}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {['Planning', 'Under Construction', 'Ready to Move', 'Sold Out'].map((status) => (
                      <SelectItem key={status} value={status}>
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="propertyLocation" className="text-xs">Address / Location</Label>
                <Input
                  id="propertyLocation"
                  className="h-10"
                  value={propertyLocation}
                  onChange={(event) => setPropertyLocation(event.target.value)}
                  placeholder="12 Greenwood Valley"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="propertyCity" className="text-xs">City / Area</Label>
                <Input
                  id="propertyCity"
                  className="h-10"
                  value={propertyCity}
                  onChange={(event) => setPropertyCity(event.target.value)}
                  placeholder="Suburbs"
                  required
                />
              </div>
            </div>

            {!editingProjectId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="propertyBuildingName" className="text-xs">
                    {isPlotLike ? 'First Block / Phase' : 'First Tower / Phase'}
                  </Label>
                  <Input
                    id="propertyBuildingName"
                    className="h-10"
                    value={propertyBuildingName}
                    onChange={(event) => setPropertyBuildingName(event.target.value)}
                    placeholder={isPlotLike ? 'Block A' : 'Phase 1'}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="propertyTotalFloors" className="text-xs">
                    {hasFloors ? 'Total Floors' : 'Total Units Planned'}
                  </Label>
                  <Input
                    id="propertyTotalFloors"
                    className="h-10"
                    type="number"
                    min="1"
                    value={propertyTotalFloors}
                    onChange={(event) => setPropertyTotalFloors(event.target.value)}
                    placeholder={hasFloors ? '12' : '20'}
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="propertyNotes" className="text-xs">Notes</Label>
              <Textarea
                id="propertyNotes"
                value={propertyNotes}
                onChange={(event) => setPropertyNotes(event.target.value)}
                placeholder="e.g. Gated community with clubhouse, 2 acres of green space, possession by Dec 2026..."
                rows={3}
                className="text-sm"
              />
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddPropertyModalOpen(false)}
                disabled={isCreatingProperty}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingProperty}>
                {isCreatingProperty
                  ? 'Saving...'
                  : editingProjectId
                    ? 'Save Changes'
                    : 'Add Property'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isAddUnitModalOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddUnitModalOpen(false);
            setEditingUnitId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[560px] w-[calc(100vw-2rem)] max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{editingUnitId ? 'Edit Property Unit' : 'Add Property Unit'}</DialogTitle>
            <DialogDescription>
              {editingUnitId
                ? 'Correct the unit number, type, floor, area or price. Existing bookings stay untouched.'
                : 'Create a new available unit under a selected project and tower or block.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateUnit} className="space-y-4">
            {!editingUnitId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Project</Label>
                  <Select value={addProjectId} onValueChange={(val) => val && handleAddProjectChange(val)}>
                    <SelectTrigger size="lg" className="w-full bg-muted/30">
                      <span className="truncate text-left">{getProjectName(addProjectId)}</span>
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Building / Tower / Block</Label>
                  <Select value={addBuildingId} onValueChange={(val) => val && setAddBuildingId(val)}>
                    <SelectTrigger size="lg" className="w-full bg-muted/30">
                      <span className="truncate text-left">
                        {addUnitBuildings.find((building) => building.id === addBuildingId)?.name || 'Select building'}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {addUnitBuildings.map((building) => (
                        <SelectItem key={building.id} value={building.id}>
                          {building.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="unitNumber" className="text-xs">
                  {isPlotLike ? 'Plot Number' : 'Unit Number'}
                </Label>
                <Input
                  id="unitNumber"
                  className="h-10"
                  value={unitNumber}
                  onChange={(event) => setUnitNumber(event.target.value)}
                  placeholder={isPlotLike ? 'P-14' : 'A-501'}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Type</Label>
                <Select value={unitType} onValueChange={(val) => val && setUnitType(val as UnitType)}>
                  <SelectTrigger size="lg" className="w-full bg-muted/30">
                    <span className="truncate text-left">{unitType}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {['1BHK', '2BHK', '3BHK', '4BHK', 'Penthouse', 'Studio', 'Villa', 'Plot', 'Resale'].map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {hasFloors && (
                <div className="space-y-1.5">
                  <Label htmlFor="unitFloor" className="text-xs">Floor</Label>
                  <Input
                    id="unitFloor"
                    className="h-10"
                    type="number"
                    min="1"
                    value={unitFloor}
                    onChange={(event) => setUnitFloor(event.target.value)}
                    placeholder="5"
                    required
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="unitArea" className="text-xs">Area Sqft</Label>
                <Input
                  id="unitArea"
                  className="h-10"
                  type="number"
                  min="1"
                  value={unitArea}
                  onChange={(event) => setUnitArea(event.target.value)}
                  placeholder="1250"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="unitPrice" className="text-xs">Price</Label>
                <Input
                  id="unitPrice"
                  className="h-10"
                  type="number"
                  min="1"
                  value={unitPrice}
                  onChange={(event) => setUnitPrice(event.target.value)}
                  placeholder="450000"
                  required
                />
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddUnitModalOpen(false)}
                disabled={isCreatingUnit}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreatingUnit || (!editingUnitId && !addBuildingId)}>
                {isCreatingUnit
                  ? 'Saving...'
                  : editingUnitId
                    ? 'Save Changes'
                    : 'Add Unit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}

export default function PropertiesPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-xs text-muted-foreground">Loading Properties...</div>}>
      <PropertiesContent />
    </Suspense>
  );
}
