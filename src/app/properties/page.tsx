'use client';

import { Spinner } from '@/components/ui/skeleton';
import React, { useState, useEffect, useMemo, Suspense, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building, Project, ProjectStatus, ProjectType, PROJECT_TYPES, PropertyUnit, UnitType } from '@/lib/types/crm';
import { crmService, ProjectSummary } from '@/lib/crm-service';
import { hasManageAccess } from '@/lib/permissions';
import { PROPERTY_CATEGORIES, CATEGORY_META, PropertyCategory, categoryForProjectType } from '@/lib/property-category';
import { BUDGET_BANDS, BudgetBand, inBudget, priceRange, projectStatusLine } from '@/lib/inventory-format';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { BookingModal } from '@/components/bookings/BookingModal';
import { ConcurrencyTestModal } from '@/components/properties/ConcurrencyTestModal';
import { BuildingMap, mapKindFor, towerWordFor } from '@/components/properties/BuildingMap';
import { ProjectGalleryCard, ProjectPhoto } from '@/components/properties/ProjectGalleryCard';
import { UnitSidePanel } from '@/components/properties/UnitSidePanel';
import { Button } from '@/components/ui/button';
import { PropertiesSkeleton } from '@/components/common/Skeletons';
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
import { Zap, Trash2, AlertCircle, ChevronLeft } from 'lucide-react';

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
// What one unit is called in the headline counts.
const UNIT_WORD: Record<PropertyCategory, [string, string]> = {
  apartment: ['home', 'homes'],
  villa: ['home', 'homes'],
  plot: ['plot', 'plots'],
  commercial: ['unit', 'units'],
  resale: ['home', 'homes'],
};
const unitWord = (category: PropertyCategory, count: number) => UNIT_WORD[category][count === 1 ? 0 : 1];

const chipClass = (on: boolean) =>
  `min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition-all cursor-pointer ${
    on
      ? 'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_0_0_#047857,0_4px_10px_-2px_rgba(16,185,129,0.35)]'
      : 'bg-card ring-1 ring-black/[0.06] dark:ring-white/[0.08] text-foreground shadow-[0_2px_0_0_rgba(0,0,0,0.04)] hover:-translate-y-0.5 hover:bg-accent/70'
  }`;

function PropertiesContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  // The open project lives in the URL (?project=…) so it can be linked to and
  // the browser's Back button returns to the gallery.
  const openProjectId = searchParams.get('project');

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [units, setUnits] = useState<PropertyUnit[]>([]);
  const [activeCategory, setActiveCategory] = useState<PropertyCategory>('apartment');
  const [manage, setManage] = useState(false);

  // Project view filters. They belong to one project, so reset on switching.
  const [towerFilter, setTowerFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [budget, setBudget] = useState<BudgetBand>('any');
  const [fadeBooked, setFadeBooked] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [filtersFor, setFiltersFor] = useState<string | null>(openProjectId);
  if (filtersFor !== openProjectId) {
    setFiltersFor(openProjectId);
    setTowerFilter('all');
    setTypeFilter('All');
    setBudget('any');
    setSelectedUnitId(null);
  }

  const [isAddPropertyModalOpen, setIsAddPropertyModalOpen] = useState(false);
  const [propertyName, setPropertyName] = useState('');
  const [propertyLocation, setPropertyLocation] = useState('');
  const [propertyCity, setPropertyCity] = useState('');
  const [propertyStatus, setPropertyStatus] = useState<ProjectStatus>('Under Construction');
  const [propertyType, setPropertyType] = useState<ProjectType>('Apartment');
  const [propertyNotes, setPropertyNotes] = useState('');
  const [propertyBuildingName, setPropertyBuildingName] = useState('');
  const [propertyTotalFloors, setPropertyTotalFloors] = useState('');
  const [propertyPossession, setPropertyPossession] = useState(''); // YYYY-MM
  const [propertyPhoto, setPropertyPhoto] = useState(''); // image URL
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
  const [towerProject, setTowerProject] = useState<ProjectSummary | null>(null);
  const [towerName, setTowerName] = useState('');
  const [towerFloors, setTowerFloors] = useState('');
  const [isSavingTower, setIsSavingTower] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Modals
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedUnitForBooking, setSelectedUnitForBooking] = useState<PropertyUnit | null>(null);
  const [isConcurrencyModalOpen, setIsConcurrencyModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  // Admins and sales reps manage inventory (the database enforces this too).
  const [canManageInventory, setCanManageInventory] = useState(false);
  // The concurrency simulator makes real bookings, so it only runs on the demo store.
  const demoMode = useMemo(() => crmService.isDemoMode(), []);
  const managing = canManageInventory && manage;

  useEffect(() => {
    const syncRole = () => setCanManageInventory(hasManageAccess(crmService.getCurrentUser()?.role));
    void Promise.resolve().then(syncRole);
    window.addEventListener('crm-user-changed', syncRole);
    return () => window.removeEventListener('crm-user-changed', syncRole);
  }, []);

  useEffect(() => {
    if (demoMode && searchParams.get('testConcurrency') === 'true') {
      void Promise.resolve().then(() => setIsConcurrencyModalOpen(true));
    }
  }, [searchParams, demoMode]);

  // Each load gets a number; a slower, older response is dropped instead of
  // overwriting newer results.
  const loadSeq = useRef(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProperties = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      const [pList, bList, uList] = await Promise.all([
        crmService.getProjects(),
        crmService.getBuildings(),
        crmService.getUnits(),
      ]);
      if (seq !== loadSeq.current) return;
      setProjects(pList);
      setBuildings(bList);
      setUnits(uList);
      setLoadError(null);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setLoadError(err instanceof Error ? err.message : 'Could not load inventory.');
    } finally {
      if (seq === loadSeq.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadProperties);
  }, [loadProperties]);

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------
  const buildingProject = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of buildings) map.set(b.id, b.project_id);
    return map;
  }, [buildings]);

  const unitsByProject = useMemo(() => {
    const map = new Map<string, PropertyUnit[]>();
    for (const u of units) {
      const pid = buildingProject.get(u.building_id);
      if (!pid) continue;
      const list = map.get(pid);
      if (list) list.push(u);
      else map.set(pid, [u]);
    }
    return map;
  }, [units, buildingProject]);

  const categorizedProjects = useMemo(() => {
    const map: Record<PropertyCategory, ProjectSummary[]> = {
      apartment: [], villa: [], plot: [], commercial: [], resale: [],
    };
    // Newest first.
    const sorted = [...projects].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    for (const p of sorted) map[categoryForProjectType(p.property_type)].push(p);
    return map;
  }, [projects]);

  const categoryProjects = categorizedProjects[activeCategory];
  const currentProject = openProjectId ? projects.find((p) => p.id === openProjectId) ?? null : null;
  const currentCategory = currentProject ? categoryForProjectType(currentProject.property_type) : activeCategory;
  const currentBuildings = useMemo(
    () =>
      currentProject
        ? buildings
            .filter((b) => b.project_id === currentProject.id)
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        : [],
    [buildings, currentProject]
  );
  const currentUnits = useMemo(
    () => (currentProject ? unitsByProject.get(currentProject.id) ?? [] : []),
    [unitsByProject, currentProject]
  );
  const currentTypes = useMemo(
    () => Array.from(new Set(currentUnits.map((u) => u.type))).sort(),
    [currentUnits]
  );
  const shownBuildings =
    towerFilter === 'all' ? currentBuildings : currentBuildings.filter((b) => b.id === towerFilter);
  const selectedUnit = selectedUnitId ? currentUnits.find((u) => u.id === selectedUnitId) ?? null : null;
  const kind = mapKindFor(currentCategory);
  const towerWord = towerWordFor(currentCategory);

  const isMatch = useCallback(
    (u: PropertyUnit) =>
      (typeFilter === 'All' || u.type === typeFilter) &&
      inBudget(u.price, budget) &&
      !(fadeBooked && u.status === 'Booked'),
    [typeFilter, budget, fadeBooked]
  );

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------
  const openProject = (project: ProjectSummary) => {
    setActiveCategory(categoryForProjectType(project.property_type));
    router.push(`/properties?project=${encodeURIComponent(project.id)}`);
    // Only the query string changes, so Next keeps the scroll position.
    window.scrollTo({ top: 0 });
  };

  const backToGallery = () => {
    if (currentProject) setActiveCategory(categoryForProjectType(currentProject.property_type));
    router.push('/properties');
    window.scrollTo({ top: 0 });
  };

  const handleBookUnit = (unit: PropertyUnit) => {
    setSelectedUnitForBooking(unit);
    setIsBookingModalOpen(true);
  };

  const getProjectName = (projectId: string) =>
    projects.find((project) => project.id === projectId)?.name || 'Select project';

  // ---------------------------------------------------------------------------
  // Property form
  // ---------------------------------------------------------------------------
  const resetAddUnitForm = (category: PropertyCategory = currentCategory) => {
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
    setPropertyPossession('');
    setPropertyPhoto('');
  };

  // Only apartment-style projects have floors; villas, plots, commercial and
  // resale are stored as a single level.
  const formHasFloors = categoryForProjectType(propertyType) === 'apartment';
  const formIsPlotLike = ['plot', 'commercial'].includes(categoryForProjectType(propertyType));
  const editingProject = editingProjectId ? projects.find((p) => p.id === editingProjectId) : undefined;

  // Links copied from chats or search results are often shortened for display
  // ("…/cropped_…0_w1080/…"), and such a link never loads.
  const photoUrlIsShortened = /…|%E2%80%A6/i.test(propertyPhoto);

  /** A trimmed http(s) URL, null for empty, or false when it is not a valid link. */
  const parsePhotoUrl = (value: string): string | null | false => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      const url = new URL(trimmed);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : false;
    } catch {
      return false;
    }
  };

  const handleCreateProperty = async (event: React.FormEvent) => {
    event.preventDefault();
    const totalFloors = formHasFloors ? Number(propertyTotalFloors) : 1;
    const isEditing = Boolean(editingProjectId);
    const possessionDate = propertyPossession ? `${propertyPossession}-01` : null;
    const photoUrl = parsePhotoUrl(propertyPhoto);
    if (photoUrlIsShortened) {
      toast.error('This image link was shortened with "…". Copy the full link and paste it again.');
      return;
    }
    if (photoUrl === false) {
      toast.error('The image URL must be a full link starting with https://');
      return;
    }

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
        const before = editingProject;
        await crmService.updateProject(editingProjectId, {
          name: propertyName.trim(),
          location: propertyLocation.trim(),
          city: propertyCity.trim(),
          status: propertyStatus,
          propertyType,
          notes: propertyNotes,
          // Only send what changed, so an unchanged form still saves before migration 016.
          possessionDate: possessionDate !== (before?.possession_date ?? null) ? possessionDate : undefined,
          featuredImage: photoUrl !== (before?.featured_image ?? null) ? photoUrl : undefined,
        });
        toast.success('Property updated.');
      } else {
        await crmService.createProject({
          name: propertyName.trim(),
          location: propertyLocation.trim(),
          city: propertyCity.trim(),
          status: propertyStatus,
          propertyType,
          notes: propertyNotes,
          possessionDate,
          featuredImage: photoUrl,
          buildingName: propertyBuildingName.trim(),
          totalFloors,
        });
        setActiveCategory(categoryForProjectType(propertyType));
        toast.success('Property added. Open it to add units.');
      }

      setIsAddPropertyModalOpen(false);
      setEditingProjectId(null);
      resetAddPropertyForm();
      await loadProperties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save property.');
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
    setPropertyPossession(project.possession_date ? project.possession_date.slice(0, 7) : '');
    setPropertyPhoto(project.featured_image ?? '');
    setPropertyBuildingName('');
    setPropertyTotalFloors('');
    setIsAddPropertyModalOpen(true);
  };

  // ---------------------------------------------------------------------------
  // Units and towers
  // ---------------------------------------------------------------------------
  const unitFormCategory = categoryForProjectType(
    projects.find((p) => p.id === addProjectId)?.property_type
  );
  const unitFormHasFloors = unitFormCategory === 'apartment';
  const addUnitBuildings = buildings.filter((building) => building.project_id === addProjectId);
  const unitFormIsPlotLike = unitFormCategory === 'plot' || unitFormCategory === 'commercial';

  const openAddUnitAt = (building: Building, floor?: number) => {
    setEditingUnitId(null);
    setAddProjectId(building.project_id);
    setAddBuildingId(building.id);
    resetAddUnitForm();
    setUnitFloor(floor ? String(floor) : '');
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
        toast.success(`${unitNumber.trim()} updated.`);
      } else {
        const created = await crmService.createUnit({
          building_id: addBuildingId,
          unit_number: unitNumber.trim(),
          type: unitType,
          floor,
          area_sqft: area,
          price,
        });
        setSelectedUnitId(created.id);
        toast.success(`${unitNumber.trim()} added.`);
      }
      setIsAddUnitModalOpen(false);
      setEditingUnitId(null);
      resetAddUnitForm();
      await loadProperties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save unit.');
    } finally {
      setIsCreatingUnit(false);
    }
  };

  const openAddTowerModal = (project: ProjectSummary) => {
    setTowerProject(project);
    setTowerName('');
    setTowerFloors('');
  };

  const towerHasFloors = towerProject ? categoryForProjectType(towerProject.property_type) === 'apartment' : false;
  const towerIsPlotLike = towerProject
    ? ['plot', 'commercial'].includes(categoryForProjectType(towerProject.property_type))
    : false;

  const handleCreateTower = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!towerProject) return;
    const totalFloors = towerHasFloors ? Number(towerFloors) : 1;
    if (!towerName.trim() || !(totalFloors > 0)) {
      toast.error('Please enter a name' + (towerHasFloors ? ' and the number of floors.' : '.'));
      return;
    }
    setIsSavingTower(true);
    try {
      await crmService.createBuilding({ projectId: towerProject.id, name: towerName.trim(), totalFloors });
      toast.success(`${towerName.trim()} added. Add its units from the + slots on the map.`);
      setTowerProject(null);
      await loadProperties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add tower or block.');
    } finally {
      setIsSavingTower(false);
    }
  };

  const handleDeleteUnit = async (unit: PropertyUnit) => {
    if (!confirm(`Delete unit ${unit.unit_number}? This cannot be undone.`)) return;
    setIsDeleting(true);
    try {
      await crmService.deleteUnit(unit.id);
      toast.success(`${unit.unit_number} deleted.`);
      setSelectedUnitId(null);
      await loadProperties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete unit.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!editingProject) return;
    if (!confirm(`Delete the property "${editingProject.name}"? This cannot be undone.`)) return;
    setIsDeleting(true);
    try {
      await crmService.deleteProject(editingProject.id);
      toast.success(`${editingProject.name} deleted.`);
      setIsAddPropertyModalOpen(false);
      setEditingProjectId(null);
      if (openProjectId === editingProject.id) router.push('/properties');
      await loadProperties();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete property.');
    } finally {
      setIsDeleting(false);
    }
  };

  const headerActions = demoMode && (
    <Button
      onClick={() => setIsConcurrencyModalOpen(true)}
      variant="outline"
      size="sm"
      className="h-9 rounded-full font-semibold text-xs hidden md:flex items-center gap-1.5 whitespace-nowrap"
    >
      <Zap className="h-3.5 w-3.5 text-foreground" />
      Simulate Concurrency Collision
    </Button>
  );

  if (isLoading) {
    return (
      <DashboardShell title="Inventory & Units">
        <PropertiesSkeleton />
      </DashboardShell>
    );
  }

  const manageToggle = canManageInventory && (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-border bg-card px-4">
      <input
        type="checkbox"
        checked={manage}
        onChange={(event) => setManage(event.target.checked)}
        className="h-4.5 w-4.5 accent-primary"
      />
      <span className="text-sm font-medium">Manage inventory</span>
    </label>
  );

  const errorCard = loadError && (
    <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 flex flex-col sm:flex-row sm:items-center gap-3" role="alert">
      <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground">Inventory could not be loaded</p>
        <p className="text-xs text-muted-foreground mt-0.5">{loadError}</p>
      </div>
      <Button size="sm" variant="outline" onClick={() => void loadProperties()} className="h-9 shrink-0">
        Retry
      </Button>
    </div>
  );

  // ---------------------------------------------------------------------------
  // Gallery view
  // ---------------------------------------------------------------------------
  const categoryLeft = categoryProjects.reduce(
    (sum, p) => sum + (unitsByProject.get(p.id) ?? []).filter((u) => u.status === 'Available').length,
    0
  );

  const galleryView = (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Projects</h2>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {categoryProjects.length === 0
              ? 'Nothing listed under this category yet.'
              : `${categoryLeft} ${unitWord(activeCategory, categoryLeft)} left across ${categoryProjects.length} project${
                  categoryProjects.length === 1 ? '' : 's'
                }, newest first.`}
          </p>
        </div>
        {manageToggle}
      </div>

      <div role="tablist" aria-label="Property category" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border">
        {PROPERTY_CATEGORIES.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveCategory(cat)}
              className={`-mb-px min-h-11 shrink-0 border-b-[3px] px-4 text-sm transition-colors cursor-pointer ${
                active
                  ? 'border-primary font-semibold text-foreground'
                  : 'border-transparent font-medium text-muted-foreground hover:text-foreground'
              }`}
            >
              {CATEGORY_META[cat].label}{' '}
              <span className="font-normal text-muted-foreground">{categorizedProjects[cat].length}</span>
            </button>
          );
        })}
      </div>

      {errorCard || (
        <>
          <div className="grid gap-5 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
            {managing && (
              <button
                type="button"
                onClick={openAddPropertyModal}
                className="min-h-60 rounded-2xl border-2 border-dashed border-primary bg-primary/8 text-base font-semibold text-primary hover:bg-primary/12 cursor-pointer"
              >
                + Add property
              </button>
            )}
            {categoryProjects.map((project) => (
              <ProjectGalleryCard
                key={project.id}
                project={project}
                units={unitsByProject.get(project.id) ?? []}
                onOpen={() => openProject(project)}
                onEdit={managing ? () => openEditPropertyModal(project) : undefined}
              />
            ))}
          </div>

          {categoryProjects.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border px-4 py-14 text-center">
              <h3 className="text-lg font-semibold text-foreground">
                No {CATEGORY_META[activeCategory].label.toLowerCase()} yet
              </h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {managing
                  ? 'Use Add property to create the first one.'
                  : canManageInventory
                    ? 'Turn on Manage inventory to add one.'
                    : 'An admin or sales rep can add one from this page.'}
              </p>
            </div>
          )}
        </>
      )}
    </>
  );

  // ---------------------------------------------------------------------------
  // Project view
  // ---------------------------------------------------------------------------
  const projectView = (() => {
    const breadcrumb = (
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        <button
          type="button"
          onClick={backToGallery}
          className="flex min-h-11 items-center gap-1 font-semibold text-primary hover:text-foreground cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
          All projects
        </button>
        {currentProject && (
          <>
            <span aria-hidden="true">/</span>
            <span>{CATEGORY_META[currentCategory].label}</span>
            <span aria-hidden="true">/</span>
            <span className="text-foreground">{currentProject.name}</span>
          </>
        )}
      </nav>
    );

    if (loadError) {
      return (
        <>
          {breadcrumb}
          {errorCard}
        </>
      );
    }

    if (!currentProject) {
      return (
        <>
          {breadcrumb}
          <div className="rounded-2xl border border-dashed border-border px-4 py-14 text-center">
            <h2 className="text-lg font-semibold text-foreground">This property is no longer listed</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">It may have been deleted. Go back to all projects to pick another.</p>
          </div>
        </>
      );
    }

    const available = currentUnits.filter((u) => u.status === 'Available');
    const range = priceRange(available);
    const summary = currentUnits.length
      ? `${available.length} of ${currentUnits.length} ${unitWord(currentCategory, currentUnits.length)} left${range ? `, ${range}` : ''}`
      : 'No units added yet';
    const place = [currentProject.location, currentProject.city].filter(Boolean).join(', ');
    const selectedBuildingName =
      (selectedUnit && buildings.find((b) => b.id === selectedUnit.building_id)?.name) || '';

    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {breadcrumb}
          {manageToggle}
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <div className="h-24 w-40 shrink-0 overflow-hidden rounded-2xl sm:h-30 sm:w-50">
            <ProjectPhoto src={currentProject.featured_image} compact />
          </div>
          <div className="min-w-64 flex-1">
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-foreground">{currentProject.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {place ? `${place}. ` : ''}
              {projectStatusLine(currentProject)}
            </p>
            <p className="mt-1.5 text-base font-semibold text-foreground tabular-nums">{summary}</p>
          </div>
          {managing && (
            <Button variant="outline" className="h-11" onClick={() => openEditPropertyModal(currentProject)}>
              Edit property
            </Button>
          )}
        </div>

        {currentUnits.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-y border-border py-3.5">
            {currentBuildings.length > 1 && (
              <div
                role="group"
                aria-label={towerWord === 'tower' ? 'Tower' : towerWord === 'block' ? 'Block' : 'Phase'}
                className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto sm:border-r sm:border-border sm:pr-5"
              >
                {[{ id: 'all', name: `All ${towerWord}s` }, ...currentBuildings].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={towerFilter === b.id}
                    onClick={() => setTowerFilter(b.id)}
                    className={chipClass(towerFilter === b.id)}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            )}
            {currentTypes.length > 1 && (
              <div role="group" aria-label="Unit type" className="flex flex-wrap gap-1.5">
                {['All', ...currentTypes].map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={typeFilter === t}
                    onClick={() => setTypeFilter(t)}
                    className={chipClass(typeFilter === t)}
                  >
                    {t === 'All' ? 'All types' : t}
                  </button>
                ))}
              </div>
            )}
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              Budget
              <Select value={budget} onValueChange={(val) => val && setBudget(val as BudgetBand)}>
                <SelectTrigger className="h-9 min-w-36 rounded-full bg-card text-sm text-foreground">
                  <span className="truncate text-left">{BUDGET_BANDS.find((b) => b.value === budget)?.label}</span>
                </SelectTrigger>
                <SelectContent>
                  {BUDGET_BANDS.map((b) => (
                    <SelectItem key={b.value} value={b.value}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={fadeBooked}
                onChange={(event) => setFadeBooked(event.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Fade booked units
            </label>
          </div>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section
            aria-label="Availability map"
            className="min-w-0 rounded-2xl ring-1 ring-black/[0.03] dark:ring-white/[0.06] bg-card p-5 shadow-card sm:p-6"
          >
            {currentUnits.length > 0 || (managing && currentBuildings.length > 0) ? (
              <BuildingMap
                category={currentCategory}
                buildings={shownBuildings}
                units={currentUnits}
                isMatch={isMatch}
                selectedUnitId={selectedUnitId}
                onSelectUnit={(u) => setSelectedUnitId(selectedUnitId === u.id ? null : u.id)}
                manage={managing}
                onAddUnit={openAddUnitAt}
                onAddTower={() => openAddTowerModal(currentProject)}
              />
            ) : (
              <div className="px-4 py-12 text-center">
                <h3 className="text-lg font-semibold text-foreground">No units in this project yet</h3>
                <p className="mx-auto mt-1.5 mb-4 max-w-sm text-sm text-muted-foreground">
                  {managing
                    ? `Add a ${towerWord}, then its units. They appear here as a ${kind === 'elevation' ? 'building' : kind === 'site' ? 'site plan' : 'row of homes'}.`
                    : canManageInventory
                      ? 'Turn on Manage inventory to add towers and units.'
                      : 'An admin or sales rep can add towers and units from this page.'}
                </p>
                {managing && (
                  <Button
                    className="h-11"
                    onClick={() =>
                      currentBuildings[0] ? openAddUnitAt(currentBuildings[0]) : openAddTowerModal(currentProject)
                    }
                  >
                    {currentBuildings[0] ? 'Add the first unit' : `Add the first ${towerWord}`}
                  </Button>
                )}
              </div>
            )}
          </section>

          <UnitSidePanel
            unit={selectedUnit}
            projectUnits={currentUnits}
            buildingName={selectedBuildingName}
            kind={kind}
            onClose={() => setSelectedUnitId(null)}
            onBook={handleBookUnit}
            onEdit={managing ? openEditUnitModal : undefined}
            onDelete={managing && !isDeleting ? handleDeleteUnit : undefined}
          />
        </div>
      </>
    );
  })();

  return (
    <DashboardShell title="Inventory & Units" actionButton={headerActions}>
      <div className="space-y-5 sm:space-y-6">{openProjectId ? projectView : galleryView}</div>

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
        isOpen={demoMode && isConcurrencyModalOpen}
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
                ? 'Changes show on the gallery card straight away.'
                : 'A new project with its photo, possession date and first tower, block or phase.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateProperty} className="space-y-3">
            <div className="flex items-center gap-4">
              <div className="h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-border">
                <ProjectPhoto
                  key={propertyPhoto.trim()}
                  src={parsePhotoUrl(propertyPhoto) || null}
                  compact
                  alt="Project photo preview"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="propertyPhoto" className="text-xs">Image URL</Label>
                <Input
                  id="propertyPhoto"
                  className="h-10"
                  type="url"
                  inputMode="url"
                  value={propertyPhoto}
                  onChange={(event) => setPropertyPhoto(event.target.value)}
                  placeholder="https://example.com/project-photo.jpg"
                />
                {photoUrlIsShortened ? (
                  <p className="text-xs font-medium text-destructive" role="alert">
                    This link was shortened with &ldquo;…&rdquo;, so it can&apos;t load. Copy the full link (right-click the
                    image, then Copy image address) and paste it again.
                  </p>
                ) : (
                <p className="text-xs text-muted-foreground">
                  A direct link to a JPG, PNG or WebP. Wide photos look best on the cards. Leave empty for the drawn placeholder.
                </p>
                )}
              </div>
            </div>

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

            <div className="space-y-1.5">
              <Label htmlFor="propertyPossession" className="text-xs">Possession</Label>
              <Input
                id="propertyPossession"
                className="h-10 sm:w-60"
                type="month"
                value={propertyPossession}
                onChange={(event) => setPropertyPossession(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">Month and year buyers can move in. Leave empty if not fixed yet.</p>
            </div>

            {!editingProjectId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="propertyBuildingName" className="text-xs">
                    {formIsPlotLike ? 'First Block / Phase' : 'First Tower / Phase'}
                  </Label>
                  <Input
                    id="propertyBuildingName"
                    className="h-10"
                    value={propertyBuildingName}
                    onChange={(event) => setPropertyBuildingName(event.target.value)}
                    placeholder={formIsPlotLike ? 'Block A' : 'Phase 1'}
                    required
                  />
                </div>

                {formHasFloors && (
                <div className="space-y-1.5">
                  <Label htmlFor="propertyTotalFloors" className="text-xs">
                    Total Floors
                  </Label>
                  <Input
                    id="propertyTotalFloors"
                    className="h-10"
                    type="number"
                    min="1"
                    value={propertyTotalFloors}
                    onChange={(event) => setPropertyTotalFloors(event.target.value)}
                    placeholder="12"
                    required
                  />
                </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="propertyNotes" className="text-xs">Notes</Label>
              <Textarea
                id="propertyNotes"
                value={propertyNotes}
                onChange={(event) => setPropertyNotes(event.target.value)}
                placeholder="e.g. Gated community with clubhouse and 2 acres of green space"
                rows={2}
                className="text-sm"
              />
            </div>

            <DialogFooter className="pt-3">
              {editingProject && canManageInventory && editingProject.unit_count === 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void handleDeleteProject()}
                  disabled={isCreatingProperty || isDeleting}
                  className="sm:mr-auto text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete property
                </Button>
              )}
              {editingProject && canManageInventory && editingProject.unit_count > 0 && (
                <p className="sm:mr-auto self-center text-xs text-muted-foreground">
                  This property has units, so it can&apos;t be deleted. Delete its units first.
                </p>
              )}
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
                  ? <><Spinner />Saving...</>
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
                : 'The new unit shows on the map as available straight away.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateUnit} className="space-y-4">
            {!editingUnitId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Project</Label>
                  <p className="flex h-10 items-center text-sm font-medium">{getProjectName(addProjectId)}</p>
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
                  {unitFormIsPlotLike ? 'Plot Number' : 'Unit Number'}
                </Label>
                <Input
                  id="unitNumber"
                  className="h-10"
                  value={unitNumber}
                  onChange={(event) => setUnitNumber(event.target.value)}
                  placeholder={unitFormIsPlotLike ? 'P-14' : 'A-501'}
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
              {unitFormHasFloors && (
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
                  ? <><Spinner />Saving...</>
                  : editingUnitId
                    ? 'Save Changes'
                    : 'Add Unit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={towerProject !== null} onOpenChange={(open) => { if (!open) setTowerProject(null); }}>
        <DialogContent className="sm:max-w-[420px] w-[calc(100vw-2rem)] p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{towerIsPlotLike ? 'Add Block / Phase' : 'Add Tower / Phase'}</DialogTitle>
            <DialogDescription>
              {towerProject ? `Adds another ${towerIsPlotLike ? 'block or phase' : 'tower or phase'} to ${towerProject.name}. You can then add units to it.` : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTower} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="towerName" className="text-xs">Name</Label>
              <Input
                id="towerName"
                className="h-10"
                value={towerName}
                onChange={(event) => setTowerName(event.target.value)}
                placeholder={towerIsPlotLike ? 'Block B' : 'Tower B'}
                required
                autoFocus
              />
            </div>
            {towerHasFloors && (
              <div className="space-y-1.5">
                <Label htmlFor="towerFloors" className="text-xs">Total Floors</Label>
                <Input
                  id="towerFloors"
                  className="h-10"
                  type="number"
                  min="1"
                  value={towerFloors}
                  onChange={(event) => setTowerFloors(event.target.value)}
                  placeholder="12"
                  required
                />
              </div>
            )}
            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setTowerProject(null)} disabled={isSavingTower}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingTower}>
                {isSavingTower ? <><Spinner />Saving...</> : 'Add'}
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
    <Suspense fallback={<DashboardShell title="Inventory & Units"><PropertiesSkeleton /></DashboardShell>}>
      <PropertiesContent />
    </Suspense>
  );
}
