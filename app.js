/**
 * SVG Animator — Animate SVG Elements with Directional Fill
 * 
 * Core Concept:
 * - User uploads SVG with shapes/paths
 * - User draws a gesture over an SVG element to define HOW it fills
 * - The stroke direction becomes the fill animation direction
 * - Original SVG elements animate their fill/visibility based on that direction
 */

// ============================================
// Application State
// ============================================

const state = {
  // SVG Data
  originalSvgContent: null,
  parsedElements: [], // Array of {element, bounds, id}
  viewBox: { x: 0, y: 0, width: 800, height: 600 },
  svgDimensions: { width: 800, height: 600 },
  
  // Drawing State
  isDrawing: false,
  isPanning: false,
  currentPath: [],
  
  // Animation Assignments: Maps element ID to animation config
  animations: [], // Array of {elementId, strokePath, direction, startPoint, endPoint, settings, group}
  
  // Animation Groups: Animations in the same group play simultaneously
  nextGroupId: 1,
  selectedAnimations: new Set(), // For multi-select grouping
  
  // View State
  zoom: 1,
  panOffset: { x: 0, y: 0 },
  lastMousePos: { x: 0, y: 0 },
  
  // Tool State
  currentTool: 'draw',
  spacePressed: false,
  selectedElement: null,
  hoveredElement: null,
  
  // Settings
  settings: {
    duration: 2,
    easing: 'ease',
    fillColor: null // null means use original color
  }
};

// Distance threshold for path simplification
const DISTANCE_THRESHOLD = 3;

// ============================================
// DOM Elements
// ============================================

const elements = {
  // Upload
  uploadZone: document.getElementById('upload-zone'),
  fileInput: document.getElementById('file-input'),
  
  // Canvas
  canvasWrapper: document.getElementById('canvas-wrapper'),
  canvasContainer: document.getElementById('canvas-container'),
  
  // Controls
  brushSize: document.getElementById('brush-size'),
  brushValue: document.getElementById('brush-value'),
  duration: document.getElementById('duration'),
  durationValue: document.getElementById('duration-value'),
  easing: document.getElementById('easing'),
  strokeColor: document.getElementById('stroke-color'),
  colorValue: document.getElementById('color-value'),
  
  // Toolbar
  toolDraw: document.getElementById('tool-draw'),
  toolPan: document.getElementById('tool-pan'),
  btnUndo: document.getElementById('btn-undo'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  btnFit: document.getElementById('btn-fit'),
  btnPreview: document.getElementById('btn-preview'),
  
  // Header buttons
  btnClear: document.getElementById('btn-clear'),
  btnExport: document.getElementById('btn-export'),
  
  // Strokes list (now animations list)
  strokesList: document.getElementById('strokes-list'),
  
  // Preview
  previewContainer: document.getElementById('preview-container'),
  btnPlayPreview: document.getElementById('btn-play-preview'),
  btnExportGif: document.getElementById('btn-export-gif'),
  
  // Status
  statusZoom: document.getElementById('status-zoom'),
  statusCoords: document.getElementById('status-coords'),
  
  // Modal
  exportModal: document.getElementById('export-modal'),
  modalClose: document.getElementById('modal-close'),
  exportTabs: document.querySelectorAll('.export-tab'),
  exportCode: document.getElementById('export-code'),
  btnCopy: document.getElementById('btn-copy'),
  btnDownload: document.getElementById('btn-download'),
  
  // Toast
  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message')
};

// ============================================
// Initialization
// ============================================

function init() {
  setupEventListeners();
  updateControlValues();
}

function setupEventListeners() {
  // File upload
  elements.uploadZone.addEventListener('click', () => elements.fileInput.click());
  elements.fileInput.addEventListener('change', handleFileUpload);
  elements.uploadZone.addEventListener('dragover', handleDragOver);
  elements.uploadZone.addEventListener('dragleave', handleDragLeave);
  elements.uploadZone.addEventListener('drop', handleDrop);
  
  // Controls
  elements.brushSize.addEventListener('input', handleBrushSizeChange);
  elements.duration.addEventListener('input', handleDurationChange);
  elements.easing.addEventListener('change', handleEasingChange);
  elements.strokeColor.addEventListener('input', handleColorChange);
  
  // Toolbar
  elements.toolDraw.addEventListener('click', () => setTool('draw'));
  elements.toolPan.addEventListener('click', () => setTool('pan'));
  elements.btnUndo.addEventListener('click', undoLastAnimation);
  elements.btnZoomIn.addEventListener('click', () => adjustZoom(0.25));
  elements.btnZoomOut.addEventListener('click', () => adjustZoom(-0.25));
  elements.btnFit.addEventListener('click', fitToView);
  elements.btnPreview.addEventListener('click', playAnimation);
  
  // Header buttons
  elements.btnClear.addEventListener('click', clearAll);
  elements.btnExport.addEventListener('click', openExportModal);
  
  // Preview
  elements.btnPlayPreview.addEventListener('click', playPreviewAnimation);
  elements.btnExportGif.addEventListener('click', exportAsGif);
  
  // Modal
  elements.modalClose.addEventListener('click', closeExportModal);
  elements.exportModal.addEventListener('click', (e) => {
    if (e.target === elements.exportModal) closeExportModal();
  });
  elements.exportTabs.forEach(tab => {
    tab.addEventListener('click', () => switchExportTab(tab.dataset.tab));
  });
  elements.btnCopy.addEventListener('click', copyToClipboard);
  elements.btnDownload.addEventListener('click', downloadPackage);
  
  // Keyboard shortcuts
  document.addEventListener('keydown', handleKeyDown);
  document.addEventListener('keyup', handleKeyUp);
}

// ============================================
// File Upload Handling
// ============================================

function handleDragOver(e) {
  e.preventDefault();
  elements.uploadZone.classList.add('dragover');
}

function handleDragLeave(e) {
  e.preventDefault();
  elements.uploadZone.classList.remove('dragover');
}

function handleDrop(e) {
  e.preventDefault();
  elements.uploadZone.classList.remove('dragover');
  
  const file = e.dataTransfer.files[0];
  if (file && (file.type === 'image/svg+xml' || file.name.endsWith('.svg'))) {
    loadSvgFile(file);
  }
}

function handleFileUpload(e) {
  const file = e.target.files[0];
  if (file) {
    loadSvgFile(file);
  }
}

function loadSvgFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const svgContent = e.target.result;
    processSvg(svgContent);
  };
  reader.readAsText(file);
}

function processSvg(svgContent) {
  // Parse the SVG
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgContent, 'image/svg+xml');
  const svgElement = doc.querySelector('svg');
  
  if (!svgElement) {
    showToast('Invalid SVG file');
    return;
  }
  
  // Extract or create viewBox
  let viewBox = svgElement.getAttribute('viewBox');
  let width = parseFloat(svgElement.getAttribute('width')) || 800;
  let height = parseFloat(svgElement.getAttribute('height')) || 600;
  
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map(parseFloat);
    state.viewBox = {
      x: parts[0] || 0,
      y: parts[1] || 0,
      width: parts[2] || width,
      height: parts[3] || height
    };
  } else {
    state.viewBox = { x: 0, y: 0, width, height };
    svgElement.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  
  // Remove hardcoded dimensions for responsive scaling
  svgElement.removeAttribute('width');
  svgElement.removeAttribute('height');
  
  // Assign IDs to all animatable elements and collect them
  state.parsedElements = [];
  let elementIndex = 0;
  
  const animatableSelectors = 'path, circle, ellipse, rect, polygon, polyline, line, text, g';
  const allElements = svgElement.querySelectorAll(animatableSelectors);
  
  allElements.forEach((el) => {
    // Skip elements that are inside defs, masks, clipPaths, etc.
    if (el.closest('defs') || el.closest('mask') || el.closest('clipPath') || el.closest('pattern')) {
      return;
    }
    
    // Assign unique ID if not present
    if (!el.id) {
      el.id = `svg-el-${elementIndex++}`;
    }
    
    // Mark as animatable
    el.setAttribute('data-animatable', 'true');
    
    state.parsedElements.push({
      id: el.id,
      tagName: el.tagName.toLowerCase(),
      element: el
    });
  });
  
  // Store the modified SVG content
  state.originalSvgContent = new XMLSerializer().serializeToString(svgElement);
  
  // Clear previous animations
  state.animations = [];
  
  // Update UI FIRST - unhide canvas so getBoundingClientRect works
  elements.uploadZone.hidden = true;
  elements.canvasWrapper.hidden = false;
  elements.btnClear.disabled = false;
  elements.btnPlayPreview.disabled = false;
  elements.btnExportGif.disabled = false;
  
  // Setup canvas AFTER container is visible (so dimensions are calculated correctly)
  // Use requestAnimationFrame to ensure the DOM has updated
  requestAnimationFrame(() => {
    setupCanvas();
    updatePreview();
    updateAnimationsList();
    
    // Fit to view
    setTimeout(fitToView, 100);
    
    showToast(`Found ${state.parsedElements.length} animatable elements`);
  });
}

// ============================================
// Canvas Setup
// ============================================

function setupCanvas() {
  // Clear existing content
  elements.canvasContainer.innerHTML = '';
  
  // Parse the original SVG
  const parser = new DOMParser();
  const doc = parser.parseFromString(state.originalSvgContent, 'image/svg+xml');
  const svgElement = doc.querySelector('svg');
  
  // Add class for styling
  svgElement.classList.add('svg-layer');
  
  // Calculate display size
  const containerRect = elements.canvasContainer.getBoundingClientRect();
  console.log('Container dimensions:', containerRect.width, containerRect.height);
  
  // Fallback if container has no dimensions yet
  const containerWidth = containerRect.width || 800;
  const containerHeight = containerRect.height || 600;
  
  const aspectRatio = state.viewBox.width / state.viewBox.height;
  
  let displayWidth, displayHeight;
  if (containerWidth / containerHeight > aspectRatio) {
    displayHeight = containerHeight * 0.8;
    displayWidth = displayHeight * aspectRatio;
  } else {
    displayWidth = containerWidth * 0.8;
    displayHeight = displayWidth / aspectRatio;
  }
  
  // Ensure minimum size
  displayWidth = Math.max(displayWidth, 200);
  displayHeight = Math.max(displayHeight, 150);
  
  console.log('SVG display size:', displayWidth, displayHeight);
  
  state.svgDimensions = { width: displayWidth, height: displayHeight };
  
  svgElement.style.width = `${displayWidth}px`;
  svgElement.style.height = `${displayHeight}px`;
  
  // Add hover/selection styles
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = `
    [data-animatable] {
      cursor: pointer;
      transition: filter 0.15s ease;
    }
    [data-animatable]:hover {
      filter: brightness(1.2) drop-shadow(0 0 4px rgba(0, 255, 136, 0.5));
    }
    [data-animatable].selected {
      filter: brightness(1.3) drop-shadow(0 0 8px rgba(0, 255, 136, 0.8));
    }
    [data-animatable].has-animation {
      outline: 2px dashed rgba(0, 255, 136, 0.6);
      outline-offset: 2px;
    }
  `;
  svgElement.insertBefore(style, svgElement.firstChild);
  
  elements.canvasContainer.appendChild(svgElement);
  
  // Create the drawing overlay layer
  const drawingLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  drawingLayer.classList.add('drawing-layer');
  drawingLayer.setAttribute('viewBox', `${state.viewBox.x} ${state.viewBox.y} ${state.viewBox.width} ${state.viewBox.height}`);
  drawingLayer.style.width = `${displayWidth}px`;
  drawingLayer.style.height = `${displayHeight}px`;
  
  // Add transparent background rect to capture mouse events
  const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bgRect.setAttribute('x', state.viewBox.x);
  bgRect.setAttribute('y', state.viewBox.y);
  bgRect.setAttribute('width', state.viewBox.width);
  bgRect.setAttribute('height', state.viewBox.height);
  bgRect.setAttribute('fill', 'transparent');
  bgRect.classList.add('drawing-bg');
  drawingLayer.appendChild(bgRect);
  
  elements.canvasContainer.appendChild(drawingLayer);
  
  // Setup events
  setupCanvasEvents(svgElement, drawingLayer);
}

function setupCanvasEvents(svgLayer, drawingLayer) {
  // Element hover/selection on the SVG layer
  svgLayer.addEventListener('mousemove', handleSvgMouseMove);
  
  // Drawing events on the overlay
  drawingLayer.addEventListener('mousedown', handleMouseDown);
  drawingLayer.addEventListener('mousemove', handleMouseMove);
  drawingLayer.addEventListener('mouseup', handleMouseUp);
  drawingLayer.addEventListener('mouseleave', handleMouseUp);
  
  // Touch support
  drawingLayer.addEventListener('touchstart', handleTouchStart, { passive: false });
  drawingLayer.addEventListener('touchmove', handleTouchMove, { passive: false });
  drawingLayer.addEventListener('touchend', handleTouchEnd);
}

// ============================================
// Coordinate Mapping
// ============================================

function screenToSvg(clientX, clientY) {
  const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
  if (!drawingLayer) return { x: 0, y: 0 };
  
  const rect = drawingLayer.getBoundingClientRect();
  
  // Calculate position within the SVG element
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;
  
  // Map to viewBox coordinates
  const x = state.viewBox.x + (relX / rect.width) * state.viewBox.width;
  const y = state.viewBox.y + (relY / rect.height) * state.viewBox.height;
  
  return { x, y };
}

// ============================================
// Element Detection
// ============================================

function handleSvgMouseMove(e) {
  const coords = screenToSvg(e.clientX, e.clientY);
  elements.statusCoords.textContent = `${Math.round(coords.x)}, ${Math.round(coords.y)}`;
}

function findElementAtPoint(x, y) {
  const svgLayer = elements.canvasContainer.querySelector('.svg-layer');
  if (!svgLayer) {
    console.error('SVG layer not found');
    return null;
  }
  
  // Find ALL elements that contain this point, then pick the smallest one
  // This ensures we select the most specific element, not a large background
  const matches = [];
  
  for (const item of state.parsedElements) {
    // Skip group elements - we want individual shapes
    if (item.tagName === 'g') continue;
    
    const element = svgLayer.querySelector(`#${CSS.escape(item.id)}`);
    if (!element) continue;
    
    const bbox = getElementBBox(element);
    
    // Check if point is inside the bounding box (with small padding)
    const padding = 5;
    if (x >= bbox.x - padding && x <= bbox.x + bbox.width + padding &&
        y >= bbox.y - padding && y <= bbox.y + bbox.height + padding) {
      // Calculate area - smaller area = more specific element
      const area = bbox.width * bbox.height;
      matches.push({ id: item.id, area, bbox });
    }
  }
  
  if (matches.length === 0) return null;
  
  // Sort by area (smallest first) and return the smallest element
  matches.sort((a, b) => a.area - b.area);
  
  // Skip very large elements that are likely backgrounds (> 80% of viewBox area)
  const viewBoxArea = state.viewBox.width * state.viewBox.height;
  const threshold = viewBoxArea * 0.8;
  
  for (const match of matches) {
    if (match.area < threshold) {
      console.log('Found element at point:', match.id, 'area:', match.area);
      return match.id;
    }
  }
  
  // If only large elements, return the smallest one anyway
  console.log('Only large elements found, using:', matches[0].id);
  return matches[0].id;
}

function findElementsAlongPath(pathPoints) {
  const elementIds = new Set();
  
  console.log('Searching for elements along', pathPoints.length, 'points');
  console.log('Parsed elements:', state.parsedElements.map(e => e.id));
  
  // Sample ALL points for better detection
  for (let i = 0; i < pathPoints.length; i++) {
    const point = pathPoints[i];
    const elementId = findElementAtPoint(point.x, point.y);
    if (elementId) {
      elementIds.add(elementId);
    }
  }
  
  console.log('Element IDs found:', Array.from(elementIds));
  return Array.from(elementIds);
}

// ============================================
// Drawing Engine
// ============================================

function handleMouseDown(e) {
  e.preventDefault();
  
  if (state.currentTool === 'pan' || state.spacePressed) {
    startPanning(e);
    return;
  }
  
  state.isDrawing = true;
  state.currentPath = [];
  
  const coords = screenToSvg(e.clientX, e.clientY);
  state.currentPath.push(coords);
  
  console.log('Drawing started at:', coords);
  createGhostStroke();
}

function handleMouseMove(e) {
  const coords = screenToSvg(e.clientX, e.clientY);
  elements.statusCoords.textContent = `${Math.round(coords.x)}, ${Math.round(coords.y)}`;
  
  if (state.isPanning) {
    handlePanning(e);
    return;
  }
  
  if (!state.isDrawing) return;
  
  // Apply distance threshold
  const lastPoint = state.currentPath[state.currentPath.length - 1];
  const distance = Math.sqrt(
    Math.pow(coords.x - lastPoint.x, 2) + 
    Math.pow(coords.y - lastPoint.y, 2)
  );
  
  if (distance >= DISTANCE_THRESHOLD) {
    state.currentPath.push(coords);
    updateGhostStroke();
  }
}

function handleMouseUp(e) {
  if (state.isPanning) {
    stopPanning();
    return;
  }
  
  if (!state.isDrawing) return;
  
  state.isDrawing = false;
  
  console.log('Drawing ended, points:', state.currentPath.length);
  
  // Need at least 2 points
  if (state.currentPath.length >= 2) {
    processDrawnPath();
  } else {
    showToast('Draw a longer stroke to define animation direction');
  }
  
  removeGhostStroke();
  state.currentPath = [];
}

// Touch handlers
function handleTouchStart(e) {
  e.preventDefault();
  const touch = e.touches[0];
  handleMouseDown({ clientX: touch.clientX, clientY: touch.clientY });
}

function handleTouchMove(e) {
  e.preventDefault();
  const touch = e.touches[0];
  handleMouseMove({ clientX: touch.clientX, clientY: touch.clientY });
}

function handleTouchEnd(e) {
  handleMouseUp(e);
}

// ============================================
// Ghost Stroke (Visual feedback while drawing)
// ============================================

function createGhostStroke() {
  const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
  if (!drawingLayer) {
    console.error('Drawing layer not found!');
    return;
  }
  
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.classList.add('ghost-stroke');
  path.setAttribute('stroke', '#00ff88');
  path.setAttribute('stroke-width', '6');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('stroke-dasharray', '10 5');
  path.setAttribute('fill', 'none');
  path.setAttribute('d', pointsToPath(state.currentPath));
  
  drawingLayer.appendChild(path);
  console.log('Ghost stroke created');
}

function updateGhostStroke() {
  const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
  const ghostStroke = drawingLayer?.querySelector('.ghost-stroke');
  if (!ghostStroke) return;
  
  ghostStroke.setAttribute('d', pointsToPath(state.currentPath));
}

function removeGhostStroke() {
  const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
  const ghostStroke = drawingLayer?.querySelector('.ghost-stroke');
  if (ghostStroke) {
    ghostStroke.remove();
  }
}

function pointsToPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y} L ${points[0].x} ${points[0].y}`;
  }
  
  let d = `M ${points[0].x} ${points[0].y}`;
  
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x} ${points[i].y}`;
  }
  
  return d;
}

// ============================================
// Process Drawn Path → Create Animation
// ============================================

function processDrawnPath() {
  console.log('Processing path with', state.currentPath.length, 'points');
  
  // Find which elements the path crosses
  const affectedElements = findElementsAlongPath(state.currentPath);
  
  console.log('Found elements:', affectedElements);
  
  if (affectedElements.length === 0) {
    showToast('Draw over an SVG element to animate it');
    return;
  }
  
  // Calculate direction from the stroke
  const startPoint = state.currentPath[0];
  const endPoint = state.currentPath[state.currentPath.length - 1];
  
  // Calculate the primary direction (angle in degrees)
  const dx = endPoint.x - startPoint.x;
  const dy = endPoint.y - startPoint.y;
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);
  
  // Calculate path complexity
  const pathLength = calculatePathLength(state.currentPath);
  const directDistance = Math.sqrt(dx * dx + dy * dy);
  const pathComplexity = directDistance > 0 ? pathLength / directDistance : 1;
  
  // Determine direction type
  let direction = 'left-to-right';
  
  // If path is complex (user drew a specific path), use custom mode
  // This allows following U-shapes, zigzags, etc.
  if (pathComplexity > 1.5 && state.currentPath.length > 10) {
    // Complex path - use custom animation that follows the drawn stroke
    direction = 'custom';
  } else if (pathComplexity > 2.5) {
    // Very circular motion
    direction = 'circular';
  } else {
    // Simple directional stroke
    if (angle >= -45 && angle < 45) {
      direction = 'left-to-right';
    } else if (angle >= 45 && angle < 135) {
      direction = 'top-to-bottom';
    } else if (angle >= -135 && angle < -45) {
      direction = 'bottom-to-top';
    } else {
      direction = 'right-to-left';
    }
  }
  
  // Create animation for each affected element
  affectedElements.forEach((elementId, index) => {
    // Check if element already has an animation
    const existingIndex = state.animations.findIndex(a => a.elementId === elementId);
    
    const animation = {
      id: Date.now() + index,
      elementId: elementId,
      direction: direction,
      startPoint: { ...startPoint },
      endPoint: { ...endPoint },
      strokePath: [...state.currentPath],
      angle: angle,
      group: state.nextGroupId++, // Each new animation starts in its own group
      settings: {
        duration: state.settings.duration,
        easing: state.settings.easing
      }
    };
    
    if (existingIndex >= 0) {
      // Replace existing animation
      state.animations[existingIndex] = animation;
    } else {
      state.animations.push(animation);
    }
    
    // Mark element as having animation
    const svgLayer = elements.canvasContainer.querySelector('.svg-layer');
    const element = svgLayer?.querySelector(`#${elementId}`);
    if (element) {
      element.classList.add('has-animation');
    }
  });
  
  showToast(`Animation assigned: ${direction} (${affectedElements.length} element${affectedElements.length > 1 ? 's' : ''})`);
  
  updateAnimationsList();
  updatePreview();
  updateButtonStates();
}

function calculatePathLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    length += Math.sqrt(dx * dx + dy * dy);
  }
  return length;
}

function generateSmoothPath(points) {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`;
  }
  
  // Use bezier curves for smooth path
  let d = `M ${points[0].x} ${points[0].y}`;
  
  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2;
    const yc = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x} ${points[i].y} ${xc} ${yc}`;
  }
  
  // Last point
  if (points.length > 1) {
    const last = points[points.length - 1];
    d += ` L ${last.x} ${last.y}`;
  }
  
  return d;
}

// ============================================
// Animation Management
// ============================================

function undoLastAnimation() {
  if (state.animations.length === 0) return;
  
  const lastAnimation = state.animations.pop();
  
  // Remove has-animation class if no other animation for this element
  const hasOtherAnimation = state.animations.some(a => a.elementId === lastAnimation.elementId);
  if (!hasOtherAnimation) {
    const svgLayer = elements.canvasContainer.querySelector('.svg-layer');
    const element = svgLayer?.querySelector(`#${lastAnimation.elementId}`);
    if (element) {
      element.classList.remove('has-animation');
    }
  }
  
  updateAnimationsList();
  updatePreview();
  updateButtonStates();
}

function deleteAnimation(animationId) {
  const index = state.animations.findIndex(a => a.id === animationId);
  if (index === -1) return;
  
  const animation = state.animations[index];
  state.animations.splice(index, 1);
  
  // Remove has-animation class if no other animation for this element
  const hasOtherAnimation = state.animations.some(a => a.elementId === animation.elementId);
  if (!hasOtherAnimation) {
    const svgLayer = elements.canvasContainer.querySelector('.svg-layer');
    const element = svgLayer?.querySelector(`#${animation.elementId}`);
    if (element) {
      element.classList.remove('has-animation');
    }
  }
  
  updateAnimationsList();
  updatePreview();
  updateButtonStates();
}

// Make deleteAnimation available globally for onclick
window.deleteAnimation = deleteAnimation;

// ============================================
// Pan & Zoom
// ============================================

function setTool(tool) {
  state.currentTool = tool;
  
  elements.toolDraw.classList.toggle('active', tool === 'draw');
  elements.toolPan.classList.toggle('active', tool === 'pan');
  
  const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
  if (drawingLayer) {
    drawingLayer.style.cursor = tool === 'pan' ? 'grab' : 'crosshair';
  }
}

function startPanning(e) {
  state.isPanning = true;
  state.lastMousePos = { x: e.clientX, y: e.clientY };
  elements.canvasContainer.classList.add('panning');
}

function handlePanning(e) {
  const dx = e.clientX - state.lastMousePos.x;
  const dy = e.clientY - state.lastMousePos.y;
  
  state.panOffset.x += dx;
  state.panOffset.y += dy;
  
  updateTransform();
  
  state.lastMousePos = { x: e.clientX, y: e.clientY };
}

function stopPanning() {
  state.isPanning = false;
  elements.canvasContainer.classList.remove('panning');
}

function adjustZoom(delta) {
  state.zoom = Math.max(0.25, Math.min(4, state.zoom + delta));
  updateTransform();
  elements.statusZoom.textContent = `${Math.round(state.zoom * 100)}%`;
}

function fitToView() {
  state.zoom = 1;
  state.panOffset = { x: 0, y: 0 };
  updateTransform();
  elements.statusZoom.textContent = '100%';
}

function updateTransform() {
  const svgLayer = elements.canvasContainer.querySelector('.svg-layer');
  const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
  
  const transform = `translate(-50%, -50%) translate(${state.panOffset.x}px, ${state.panOffset.y}px) scale(${state.zoom})`;
  
  if (svgLayer) svgLayer.style.transform = transform;
  if (drawingLayer) drawingLayer.style.transform = transform;
}

// ============================================
// Controls
// ============================================

function handleBrushSizeChange(e) {
  // Brush size now represents stroke width for visual feedback
  elements.brushValue.textContent = `${e.target.value}px`;
}

function handleDurationChange(e) {
  state.settings.duration = parseFloat(e.target.value);
  elements.durationValue.textContent = `${state.settings.duration.toFixed(1)}s`;
}

function handleEasingChange(e) {
  state.settings.easing = e.target.value;
}

function handleColorChange(e) {
  state.settings.fillColor = e.target.value;
  elements.colorValue.textContent = e.target.value;
}

function updateControlValues() {
  elements.brushValue.textContent = `${elements.brushSize.value}px`;
  elements.durationValue.textContent = `${state.settings.duration.toFixed(1)}s`;
  elements.colorValue.textContent = state.settings.fillColor || '#00ff88';
}

// ============================================
// UI Updates
// ============================================

function updateAnimationsList() {
  if (state.animations.length === 0) {
    elements.strokesList.innerHTML = `
      <div class="strokes-empty">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
        </svg>
        <p>Draw over SVG elements to define their fill animation direction</p>
      </div>
    `;
    return;
  }
  
  const directionIcons = {
    'left-to-right': '→',
    'right-to-left': '←',
    'top-to-bottom': '↓',
    'bottom-to-top': '↑',
    'circular': '↻',
    'custom': '✎'
  };
  
  // Group animations by their group ID for display
  const groups = {};
  state.animations.forEach(anim => {
    if (!groups[anim.group]) groups[anim.group] = [];
    groups[anim.group].push(anim);
  });
  
  // Generate group colors
  const groupColors = ['#00ff88', '#00d4ff', '#ff8c42', '#ff6b6b', '#a855f7', '#06b6d4'];
  
  let html = '';
  
  // Add group controls if we have animations
  if (state.animations.length > 1) {
    html += `
      <div class="group-controls">
        <button class="btn btn-sm" onclick="groupSelectedAnimations()" title="Group selected to play simultaneously">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
            <path d="M16 16v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h4"/>
            <rect x="14" y="2" width="8" height="8" rx="1"/>
          </svg>
          Group Selected
        </button>
        <button class="btn btn-sm" onclick="ungroupSelectedAnimations()" title="Ungroup to play sequentially">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
            <rect x="2" y="2" width="8" height="8" rx="1"/>
            <rect x="14" y="14" width="8" height="8" rx="1"/>
          </svg>
          Ungroup
        </button>
      </div>
    `;
  }
  
  html += state.animations.map((anim, index) => {
    const isSelected = state.selectedAnimations.has(anim.id);
    const groupColor = groupColors[(anim.group - 1) % groupColors.length];
    const groupSize = groups[anim.group].length;
    const groupLabel = groupSize > 1 ? `G${anim.group}` : '';
    
    return `
    <div class="stroke-item ${isSelected ? 'selected' : ''}" data-id="${anim.id}" onclick="toggleAnimationSelection(${anim.id}, event)">
      <input type="checkbox" class="stroke-checkbox" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation(); toggleAnimationSelection(${anim.id}, event)">
      <div class="stroke-color" style="background: ${groupColor}; display: flex; align-items: center; justify-content: center; font-size: 12px; width: 24px; height: 24px; border-radius: 4px;">
        ${directionIcons[anim.direction] || '→'}
      </div>
      <div class="stroke-info">
        <div class="stroke-name">${anim.elementId} ${groupLabel ? `<span class="group-badge" style="background: ${groupColor}40; color: ${groupColor};">${groupLabel}</span>` : ''}</div>
        <div class="stroke-length">${anim.direction} • ${anim.settings.duration}s</div>
      </div>
      <button class="stroke-delete" onclick="event.stopPropagation(); deleteAnimation(${anim.id})" title="Delete animation">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18"/>
          <line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>
  `}).join('');
  
  elements.strokesList.innerHTML = html;
}

// Toggle animation selection for grouping
function toggleAnimationSelection(animId, event) {
  if (state.selectedAnimations.has(animId)) {
    state.selectedAnimations.delete(animId);
  } else {
    state.selectedAnimations.add(animId);
  }
  updateAnimationsList();
}
window.toggleAnimationSelection = toggleAnimationSelection;

// Group selected animations to play simultaneously
function groupSelectedAnimations() {
  if (state.selectedAnimations.size < 2) {
    showToast('Select at least 2 animations to group');
    return;
  }
  
  // Find the minimum group ID among selected
  const newGroupId = Math.min(...Array.from(state.selectedAnimations).map(id => {
    const anim = state.animations.find(a => a.id === id);
    return anim ? anim.group : Infinity;
  }));
  
  // Assign all selected to the same group
  state.animations.forEach(anim => {
    if (state.selectedAnimations.has(anim.id)) {
      anim.group = newGroupId;
    }
  });
  
  state.selectedAnimations.clear();
  updateAnimationsList();
  updatePreview();
  showToast('Animations grouped - they will play simultaneously');
}
window.groupSelectedAnimations = groupSelectedAnimations;

// Ungroup selected animations
function ungroupSelectedAnimations() {
  state.animations.forEach(anim => {
    if (state.selectedAnimations.has(anim.id)) {
      anim.group = state.nextGroupId++;
    }
  });
  
  state.selectedAnimations.clear();
  updateAnimationsList();
  updatePreview();
  showToast('Animations ungrouped - they will play sequentially');
}
window.ungroupSelectedAnimations = ungroupSelectedAnimations;

function updateButtonStates() {
  elements.btnUndo.disabled = state.animations.length === 0;
  elements.btnExport.disabled = state.animations.length === 0;
}

function updatePreview() {
  if (!state.originalSvgContent) {
    elements.previewContainer.innerHTML = `
      <div class="preview-placeholder">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <rect x="2" y="2" width="20" height="20" rx="2"/>
          <circle cx="8" cy="8" r="2"/>
          <path d="M21 15l-5-5L5 21"/>
        </svg>
        <p>Upload an SVG to see preview</p>
      </div>
    `;
    return;
  }
  
  // Generate preview SVG with animations
  const previewSvg = generateAnimatedSvg(true);
  elements.previewContainer.innerHTML = previewSvg;
}

// ============================================
// Animation Generation
// ============================================

function generateAnimatedSvg(autoPlay = false) {
  if (!state.originalSvgContent) return '';
  
  // Parse the original SVG
  const parser = new DOMParser();
  const doc = parser.parseFromString(state.originalSvgContent, 'image/svg+xml');
  const svgElement = doc.querySelector('svg');
  
  // Remove our editor-specific attributes and styles
  const editorStyle = svgElement.querySelector('style');
  if (editorStyle && editorStyle.textContent.includes('data-animatable')) {
    editorStyle.remove();
  }
  
  svgElement.querySelectorAll('[data-animatable]').forEach(el => {
    el.removeAttribute('data-animatable');
    el.classList.remove('has-animation', 'selected');
  });
  
  if (state.animations.length === 0) {
    return new XMLSerializer().serializeToString(svgElement);
  }
  
  // Ensure defs exists
  let defs = svgElement.querySelector('defs');
  if (!defs) {
    defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    svgElement.insertBefore(defs, svgElement.firstChild);
  }
  
  // Generate unique prefix for this export
  const prefix = `anim-${Date.now()}`;
  
  // Calculate delays based on groups
  // Animations in the same group play simultaneously (same delay)
  // Groups are processed in order of their first appearance
  const groupDelays = {};
  const groupDurations = {};
  let currentDelay = 0;
  
  // First pass: determine delay for each group
  const processedGroups = new Set();
  state.animations.forEach(anim => {
    if (!processedGroups.has(anim.group)) {
      processedGroups.add(anim.group);
      groupDelays[anim.group] = currentDelay;
      
      // Find max duration in this group
      const groupAnims = state.animations.filter(a => a.group === anim.group);
      const maxDuration = Math.max(...groupAnims.map(a => a.settings.duration));
      groupDurations[anim.group] = maxDuration;
      
      currentDelay += maxDuration;
    }
  });
  
  // Create clip paths and animations for each animated element
  let cssAnimations = '';
  
  state.animations.forEach((anim, index) => {
    const element = svgElement.querySelector(`#${anim.elementId}`);
    if (!element) return;
    
    // Get element bounding box
    const bbox = getElementBBox(element);
    
    // Create clip path based on direction
    const clipId = `${prefix}-clip-${index}`;
    const clipPath = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
    clipPath.setAttribute('id', clipId);
    
    const clipRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    clipRect.classList.add(`${prefix}-rect-${index}`);
    
    // Set initial clip rect based on direction
    switch (anim.direction) {
      case 'left-to-right':
        clipRect.setAttribute('x', bbox.x);
        clipRect.setAttribute('y', bbox.y);
        clipRect.setAttribute('width', '0');
        clipRect.setAttribute('height', bbox.height);
        break;
      case 'right-to-left':
        clipRect.setAttribute('x', bbox.x + bbox.width);
        clipRect.setAttribute('y', bbox.y);
        clipRect.setAttribute('width', '0');
        clipRect.setAttribute('height', bbox.height);
        break;
      case 'top-to-bottom':
        clipRect.setAttribute('x', bbox.x);
        clipRect.setAttribute('y', bbox.y);
        clipRect.setAttribute('width', bbox.width);
        clipRect.setAttribute('height', '0');
        break;
      case 'bottom-to-top':
        clipRect.setAttribute('x', bbox.x);
        clipRect.setAttribute('y', bbox.y + bbox.height);
        clipRect.setAttribute('width', bbox.width);
        clipRect.setAttribute('height', '0');
        break;
      case 'circular':
        // For circular, we'll use a circle clip that grows
        clipRect.remove();
        const clipCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        clipCircle.classList.add(`${prefix}-circle-${index}`);
        clipCircle.setAttribute('cx', bbox.x + bbox.width / 2);
        clipCircle.setAttribute('cy', bbox.y + bbox.height / 2);
        clipCircle.setAttribute('r', '0');
        clipPath.appendChild(clipCircle);
        break;
      case 'custom':
        // For custom paths, use the drawn stroke as a mask with animated stroke-dashoffset
        clipRect.remove();
        // Create a path that follows the user's drawn stroke
        const customPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        customPath.classList.add(`${prefix}-custom-${index}`);
        customPath.setAttribute('d', generateSmoothPath(anim.strokePath));
        customPath.setAttribute('stroke', 'white');
        customPath.setAttribute('stroke-width', Math.max(bbox.width, bbox.height) * 1.5); // Wide enough to cover element
        customPath.setAttribute('stroke-linecap', 'round');
        customPath.setAttribute('stroke-linejoin', 'round');
        customPath.setAttribute('fill', 'none');
        clipPath.appendChild(customPath);
        break;
    }
    
    if (anim.direction !== 'circular' && anim.direction !== 'custom') {
      clipPath.appendChild(clipRect);
    }
    
    defs.appendChild(clipPath);
    
    // Apply clip path to element
    element.setAttribute('clip-path', `url(#${clipId})`);
    
    // Get delay from group
    const delay = groupDelays[anim.group];
    
    if (anim.direction === 'circular') {
      const maxRadius = Math.sqrt(bbox.width * bbox.width + bbox.height * bbox.height) / 2 + 10;
      cssAnimations += `
        .${prefix}-circle-${index} {
          animation: ${prefix}-grow-${index} ${anim.settings.duration}s ${anim.settings.easing} ${delay}s ${autoPlay ? 'forwards' : 'paused'};
        }
        @keyframes ${prefix}-grow-${index} {
          from { r: 0; }
          to { r: ${maxRadius}; }
        }
      `;
    } else if (anim.direction === 'custom') {
      // Calculate approximate path length for the drawn stroke
      const strokeLength = calculatePathLength(anim.strokePath);
      cssAnimations += `
        .${prefix}-custom-${index} {
          stroke-dasharray: ${strokeLength};
          stroke-dashoffset: ${strokeLength};
          animation: ${prefix}-draw-${index} ${anim.settings.duration}s ${anim.settings.easing} ${delay}s ${autoPlay ? 'forwards' : 'paused'};
        }
        @keyframes ${prefix}-draw-${index} {
          from { stroke-dashoffset: ${strokeLength}; }
          to { stroke-dashoffset: 0; }
        }
      `;
    } else {
      let fromProps, toProps;
      
      switch (anim.direction) {
        case 'left-to-right':
          fromProps = `width: 0;`;
          toProps = `width: ${bbox.width}px;`;
          break;
        case 'right-to-left':
          fromProps = `x: ${bbox.x + bbox.width}; width: 0;`;
          toProps = `x: ${bbox.x}; width: ${bbox.width}px;`;
          break;
        case 'top-to-bottom':
          fromProps = `height: 0;`;
          toProps = `height: ${bbox.height}px;`;
          break;
        case 'bottom-to-top':
          fromProps = `y: ${bbox.y + bbox.height}; height: 0;`;
          toProps = `y: ${bbox.y}; height: ${bbox.height}px;`;
          break;
      }
      
      cssAnimations += `
        .${prefix}-rect-${index} {
          animation: ${prefix}-reveal-${index} ${anim.settings.duration}s ${anim.settings.easing} ${delay}s ${autoPlay ? 'forwards' : 'paused'};
        }
        @keyframes ${prefix}-reveal-${index} {
          from { ${fromProps} }
          to { ${toProps} }
        }
      `;
    }
  });
  
  // Add style element with animations
  const animStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  animStyle.textContent = cssAnimations;
  defs.appendChild(animStyle);
  
  return new XMLSerializer().serializeToString(svgElement);
}

function getElementBBox(element) {
  // Try to calculate bounding box from element attributes
  const tagName = element.tagName.toLowerCase();
  
  switch (tagName) {
    case 'rect':
      return {
        x: parseFloat(element.getAttribute('x')) || 0,
        y: parseFloat(element.getAttribute('y')) || 0,
        width: parseFloat(element.getAttribute('width')) || 0,
        height: parseFloat(element.getAttribute('height')) || 0
      };
    
    case 'circle':
      const cx = parseFloat(element.getAttribute('cx')) || 0;
      const cy = parseFloat(element.getAttribute('cy')) || 0;
      const r = parseFloat(element.getAttribute('r')) || 0;
      return {
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2
      };
    
    case 'ellipse':
      const ecx = parseFloat(element.getAttribute('cx')) || 0;
      const ecy = parseFloat(element.getAttribute('cy')) || 0;
      const rx = parseFloat(element.getAttribute('rx')) || 0;
      const ry = parseFloat(element.getAttribute('ry')) || 0;
      return {
        x: ecx - rx,
        y: ecy - ry,
        width: rx * 2,
        height: ry * 2
      };
    
    case 'line':
      const x1 = parseFloat(element.getAttribute('x1')) || 0;
      const y1 = parseFloat(element.getAttribute('y1')) || 0;
      const x2 = parseFloat(element.getAttribute('x2')) || 0;
      const y2 = parseFloat(element.getAttribute('y2')) || 0;
      return {
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        width: Math.abs(x2 - x1),
        height: Math.abs(y2 - y1)
      };
    
    case 'polygon':
    case 'polyline':
      const points = element.getAttribute('points');
      if (points) {
        const coords = points.trim().split(/[\s,]+/).map(parseFloat);
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < coords.length; i += 2) {
          minX = Math.min(minX, coords[i]);
          maxX = Math.max(maxX, coords[i]);
          minY = Math.min(minY, coords[i + 1]);
          maxY = Math.max(maxY, coords[i + 1]);
        }
        return {
          x: minX,
          y: minY,
          width: maxX - minX,
          height: maxY - minY
        };
      }
      break;
    
    case 'path':
      // For paths, we need to parse the d attribute - simplified approach
      return estimatePathBBox(element.getAttribute('d'));
    
    case 'text':
      // Estimate text bbox
      const tx = parseFloat(element.getAttribute('x')) || 0;
      const ty = parseFloat(element.getAttribute('y')) || 0;
      const fontSize = parseFloat(element.getAttribute('font-size')) || 16;
      const textLength = (element.textContent || '').length;
      return {
        x: tx,
        y: ty - fontSize,
        width: textLength * fontSize * 0.6,
        height: fontSize * 1.2
      };
    
    case 'g':
      // For groups, combine children bboxes
      let gMinX = Infinity, gMinY = Infinity, gMaxX = -Infinity, gMaxY = -Infinity;
      element.querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line, text').forEach(child => {
        const childBox = getElementBBox(child);
        gMinX = Math.min(gMinX, childBox.x);
        gMinY = Math.min(gMinY, childBox.y);
        gMaxX = Math.max(gMaxX, childBox.x + childBox.width);
        gMaxY = Math.max(gMaxY, childBox.y + childBox.height);
      });
      if (gMinX !== Infinity) {
        return {
          x: gMinX,
          y: gMinY,
          width: gMaxX - gMinX,
          height: gMaxY - gMinY
        };
      }
      break;
  }
  
  // Default fallback
  return { x: 0, y: 0, width: 100, height: 100 };
}

function estimatePathBBox(d) {
  if (!d) return { x: 0, y: 0, width: 100, height: 100 };
  
  // Extract all numbers from the path
  const numbers = d.match(/-?[\d.]+/g);
  if (!numbers || numbers.length < 2) {
    return { x: 0, y: 0, width: 100, height: 100 };
  }
  
  const coords = numbers.map(parseFloat);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  
  // Simple approach: treat pairs as x,y coordinates
  for (let i = 0; i < coords.length - 1; i += 2) {
    const x = coords[i];
    const y = coords[i + 1];
    if (!isNaN(x) && !isNaN(y)) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  
  if (minX === Infinity) {
    return { x: 0, y: 0, width: 100, height: 100 };
  }
  
  return {
    x: minX,
    y: minY,
    width: maxX - minX || 10,
    height: maxY - minY || 10
  };
}

// ============================================
// Animation Playback
// ============================================

function playAnimation() {
  if (state.animations.length === 0) return;
  
  updatePreview();
  
  // The preview SVG has the animations - just need to restart them
  const previewSvg = elements.previewContainer.querySelector('svg');
  if (previewSvg) {
    // Clone and replace to restart animations
    const clone = previewSvg.cloneNode(true);
    previewSvg.parentNode.replaceChild(clone, previewSvg);
  }
  
  showToast('Playing animation...');
}

function playPreviewAnimation() {
  playAnimation();
}

// ============================================
// GIF Export
// ============================================

async function exportAsGif() {
  if (state.animations.length === 0) {
    showToast('Add animations first');
    return;
  }
  
  // Check if libraries are loaded
  if (typeof html2canvas === 'undefined' || typeof GIF === 'undefined') {
    showToast('GIF libraries not loaded. Please refresh and try again.');
    return;
  }
  
  showToast('Generating GIF... This may take a moment');
  
  // Calculate total animation duration
  const groupDelays = {};
  let totalDuration = 0;
  const processedGroups = new Set();
  
  state.animations.forEach(anim => {
    if (!processedGroups.has(anim.group)) {
      processedGroups.add(anim.group);
      groupDelays[anim.group] = totalDuration;
      const groupAnims = state.animations.filter(a => a.group === anim.group);
      const maxDuration = Math.max(...groupAnims.map(a => a.settings.duration));
      totalDuration += maxDuration;
    }
  });
  
  // GIF settings
  const fps = 20;
  const frameCount = Math.ceil(totalDuration * fps) + fps; // Extra second at end
  const frameDelay = 1000 / fps;
  
  // Create GIF encoder
  const gif = new GIF({
    workers: 2,
    quality: 10,
    width: 400,
    height: 300,
    workerScript: 'https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js'
  });
  
  // Create a temporary container for rendering
  const tempContainer = document.createElement('div');
  tempContainer.style.cssText = 'position: fixed; left: -9999px; top: -9999px; width: 400px; height: 300px; background: #1a222c;';
  document.body.appendChild(tempContainer);
  
  try {
    // Generate frames
    for (let frame = 0; frame < frameCount; frame++) {
      const progress = frame / fps; // Time in seconds
      
      // Generate SVG at this point in time
      const frameSvg = generateAnimationFrame(progress, totalDuration);
      tempContainer.innerHTML = frameSvg;
      
      // Wait for render
      await new Promise(r => setTimeout(r, 50));
      
      // Capture frame
      const canvas = await html2canvas(tempContainer, {
        backgroundColor: '#1a222c',
        scale: 1,
        logging: false
      });
      
      gif.addFrame(canvas, { delay: frameDelay, copy: true });
    }
    
    // Render GIF
    gif.on('finished', function(blob) {
      // Download
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'svg-animation.gif';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      showToast('GIF exported successfully!');
    });
    
    gif.render();
    
  } catch (error) {
    console.error('GIF export error:', error);
    showToast('Failed to export GIF');
  } finally {
    document.body.removeChild(tempContainer);
  }
}

function generateAnimationFrame(timeSeconds, totalDuration) {
  if (!state.originalSvgContent) return '';
  
  const parser = new DOMParser();
  const doc = parser.parseFromString(state.originalSvgContent, 'image/svg+xml');
  const svgElement = doc.querySelector('svg');
  
  // Remove editor styles
  const editorStyle = svgElement.querySelector('style');
  if (editorStyle && editorStyle.textContent.includes('data-animatable')) {
    editorStyle.remove();
  }
  
  svgElement.querySelectorAll('[data-animatable]').forEach(el => {
    el.removeAttribute('data-animatable');
    el.classList.remove('has-animation', 'selected');
  });
  
  // Set viewBox preserving aspect ratio
  svgElement.setAttribute('width', '400');
  svgElement.setAttribute('height', '300');
  svgElement.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  
  if (state.animations.length === 0) {
    return new XMLSerializer().serializeToString(svgElement);
  }
  
  // Calculate group delays
  const groupDelays = {};
  const groupDurations = {};
  let currentDelay = 0;
  const processedGroups = new Set();
  
  state.animations.forEach(anim => {
    if (!processedGroups.has(anim.group)) {
      processedGroups.add(anim.group);
      groupDelays[anim.group] = currentDelay;
      const groupAnims = state.animations.filter(a => a.group === anim.group);
      const maxDuration = Math.max(...groupAnims.map(a => a.settings.duration));
      groupDurations[anim.group] = maxDuration;
      currentDelay += maxDuration;
    }
  });
  
  // Ensure defs exists
  let defs = svgElement.querySelector('defs');
  if (!defs) {
    defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    svgElement.insertBefore(defs, svgElement.firstChild);
  }
  
  // Apply clip paths at current time
  state.animations.forEach((anim, index) => {
    const element = svgElement.querySelector(`#${anim.elementId}`);
    if (!element) return;
    
    const bbox = getElementBBox(element);
    const delay = groupDelays[anim.group];
    const duration = anim.settings.duration;
    
    // Calculate progress for this animation (0 to 1)
    let progress = 0;
    if (timeSeconds >= delay) {
      progress = Math.min(1, (timeSeconds - delay) / duration);
    }
    
    // Apply easing
    progress = applyEasing(progress, anim.settings.easing);
    
    // Create clip path at this progress
    const clipId = `frame-clip-${index}`;
    const clipPath = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
    clipPath.setAttribute('id', clipId);
    
    if (anim.direction === 'circular') {
      const maxRadius = Math.sqrt(bbox.width * bbox.width + bbox.height * bbox.height) / 2 + 10;
      const currentRadius = maxRadius * progress;
      
      const clipCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      clipCircle.setAttribute('cx', bbox.x + bbox.width / 2);
      clipCircle.setAttribute('cy', bbox.y + bbox.height / 2);
      clipCircle.setAttribute('r', currentRadius);
      clipPath.appendChild(clipCircle);
    } else if (anim.direction === 'custom') {
      // Custom path animation - use stroke-dashoffset
      const customPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      customPath.setAttribute('d', generateSmoothPath(anim.strokePath));
      customPath.setAttribute('stroke', 'white');
      customPath.setAttribute('stroke-width', Math.max(bbox.width, bbox.height) * 1.5);
      customPath.setAttribute('stroke-linecap', 'round');
      customPath.setAttribute('stroke-linejoin', 'round');
      customPath.setAttribute('fill', 'none');
      
      const pathLength = calculatePathLength(anim.strokePath);
      customPath.setAttribute('stroke-dasharray', pathLength);
      customPath.setAttribute('stroke-dashoffset', pathLength * (1 - progress));
      
      clipPath.appendChild(customPath);
    } else {
      const clipRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      
      switch (anim.direction) {
        case 'left-to-right':
          clipRect.setAttribute('x', bbox.x);
          clipRect.setAttribute('y', bbox.y);
          clipRect.setAttribute('width', bbox.width * progress);
          clipRect.setAttribute('height', bbox.height);
          break;
        case 'right-to-left':
          clipRect.setAttribute('x', bbox.x + bbox.width * (1 - progress));
          clipRect.setAttribute('y', bbox.y);
          clipRect.setAttribute('width', bbox.width * progress);
          clipRect.setAttribute('height', bbox.height);
          break;
        case 'top-to-bottom':
          clipRect.setAttribute('x', bbox.x);
          clipRect.setAttribute('y', bbox.y);
          clipRect.setAttribute('width', bbox.width);
          clipRect.setAttribute('height', bbox.height * progress);
          break;
        case 'bottom-to-top':
          clipRect.setAttribute('x', bbox.x);
          clipRect.setAttribute('y', bbox.y + bbox.height * (1 - progress));
          clipRect.setAttribute('width', bbox.width);
          clipRect.setAttribute('height', bbox.height * progress);
          break;
      }
      
      clipPath.appendChild(clipRect);
    }
    
    defs.appendChild(clipPath);
    element.setAttribute('clip-path', `url(#${clipId})`);
  });
  
  return new XMLSerializer().serializeToString(svgElement);
}

function applyEasing(t, easing) {
  switch (easing) {
    case 'linear':
      return t;
    case 'ease':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case 'ease-in':
      return t * t;
    case 'ease-out':
      return 1 - (1 - t) * (1 - t);
    case 'ease-in-out':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    default:
      return t;
  }
}

// ============================================
// Export Generation
// ============================================

function generateHtmlExport() {
  const animatedSvg = generateAnimatedSvg(true);
  
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SVG Animation</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, #0a0e14 0%, #1a222c 100%);
    }
    .svg-container {
      max-width: 90vw;
      max-height: 90vh;
      padding: 2rem;
    }
    .svg-container svg {
      width: 100%;
      height: auto;
      filter: drop-shadow(0 10px 40px rgba(0, 0, 0, 0.3));
    }
    .replay-btn {
      position: fixed;
      bottom: 2rem;
      right: 2rem;
      padding: 1rem 2rem;
      background: #00ff88;
      color: #0a0e14;
      border: none;
      border-radius: 50px;
      font-family: system-ui, sans-serif;
      font-size: 1rem;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .replay-btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 24px rgba(0, 255, 136, 0.3);
    }
  </style>
</head>
<body>
  <div class="svg-container" id="svg-container">
    ${animatedSvg}
  </div>
  
  <button class="replay-btn" onclick="replayAnimation()">Replay Animation</button>
  
  <script>
    function replayAnimation() {
      const container = document.getElementById('svg-container');
      const svg = container.querySelector('svg');
      const clone = svg.cloneNode(true);
      container.replaceChild(clone, svg);
    }
  </script>
</body>
</html>`;
}

function generateCssExport() {
  let css = `/* SVG Fill Animation Styles */
/* Generated by SVG Animator */

/* Animation Configuration */
`;
  
  let totalDelay = 0;
  
  state.animations.forEach((anim, index) => {
    const element = document.querySelector(`#${anim.elementId}`);
    const bbox = element ? getElementBBox(element) : { x: 0, y: 0, width: 100, height: 100 };
    
    css += `
/* Element: ${anim.elementId} | Direction: ${anim.direction} */
`;
    
    if (anim.direction === 'circular') {
      const maxRadius = Math.sqrt(bbox.width * bbox.width + bbox.height * bbox.height) / 2 + 10;
      css += `@keyframes reveal-${index} {
  from { r: 0; }
  to { r: ${maxRadius}; }
}

.clip-circle-${index} {
  animation: reveal-${index} ${anim.settings.duration}s ${anim.settings.easing} ${totalDelay}s forwards;
}
`;
    } else {
      let fromProps, toProps;
      
      switch (anim.direction) {
        case 'left-to-right':
          fromProps = `width: 0;`;
          toProps = `width: ${bbox.width}px;`;
          break;
        case 'right-to-left':
          fromProps = `x: ${bbox.x + bbox.width}; width: 0;`;
          toProps = `x: ${bbox.x}; width: ${bbox.width}px;`;
          break;
        case 'top-to-bottom':
          fromProps = `height: 0;`;
          toProps = `height: ${bbox.height}px;`;
          break;
        case 'bottom-to-top':
          fromProps = `y: ${bbox.y + bbox.height}; height: 0;`;
          toProps = `y: ${bbox.y}; height: ${bbox.height}px;`;
          break;
      }
      
      css += `@keyframes reveal-${index} {
  from { ${fromProps} }
  to { ${toProps} }
}

.clip-rect-${index} {
  animation: reveal-${index} ${anim.settings.duration}s ${anim.settings.easing} ${totalDelay}s forwards;
}
`;
    }
    
    totalDelay += anim.settings.duration;
  });
  
  css += `
/* Total animation duration: ${totalDelay}s */`;
  
  return css;
}

function generateCombinedExport() {
  return `<!-- ========================================
    SVG Fill Animation - Complete Package
    Generated by SVG Animator
    
    How it works:
    - Each SVG element has a clip-path applied
    - The clip-path animates to reveal the element
    - Direction is based on your drawing gesture
    ======================================== -->

${generateHtmlExport()}

<!-- 
  ========================================
  Animation Details
  ========================================
${state.animations.map((a, i) => `  
  ${i + 1}. ${a.elementId}
     Direction: ${a.direction}
     Duration: ${a.settings.duration}s
     Easing: ${a.settings.easing}
`).join('')}
  ========================================
  
  To replay the animation programmatically:
  
  function replayAnimation() {
    const container = document.getElementById('svg-container');
    const svg = container.querySelector('svg');
    const clone = svg.cloneNode(true);
    container.replaceChild(clone, svg);
  }
-->`;
}

// ============================================
// Modal & Export
// ============================================

let currentExportTab = 'html';

function openExportModal() {
  elements.exportModal.hidden = false;
  switchExportTab('html');
}

function closeExportModal() {
  elements.exportModal.hidden = true;
}

function switchExportTab(tab) {
  currentExportTab = tab;
  
  elements.exportTabs.forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tab);
  });
  
  let code = '';
  switch (tab) {
    case 'html':
      code = generateHtmlExport();
      break;
    case 'css':
      code = generateCssExport();
      break;
    case 'combined':
      code = generateCombinedExport();
      break;
  }
  
  elements.exportCode.textContent = code;
}

function copyToClipboard() {
  const code = elements.exportCode.textContent;
  navigator.clipboard.writeText(code).then(() => {
    showToast('Copied to clipboard!');
  }).catch(() => {
    showToast('Failed to copy');
  });
}

function downloadPackage() {
  const htmlContent = generateHtmlExport();
  const blob = new Blob([htmlContent], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = 'svg-animation.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  showToast('Downloaded successfully!');
}

// ============================================
// Toast Notifications
// ============================================

function showToast(message) {
  elements.toastMessage.textContent = message;
  elements.toast.hidden = false;
  
  setTimeout(() => {
    elements.toast.hidden = true;
  }, 2500);
}

// ============================================
// Keyboard Shortcuts
// ============================================

function handleKeyDown(e) {
  if (e.code === 'Space' && !state.spacePressed) {
    state.spacePressed = true;
    const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
    if (drawingLayer) {
      drawingLayer.style.cursor = 'grab';
    }
  }
  
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
    e.preventDefault();
    undoLastAnimation();
  }
  
  if (e.key === 'Escape') {
    closeExportModal();
  }
}

function handleKeyUp(e) {
  if (e.code === 'Space') {
    state.spacePressed = false;
    const drawingLayer = elements.canvasContainer.querySelector('.drawing-layer');
    if (drawingLayer && state.currentTool === 'draw') {
      drawingLayer.style.cursor = 'crosshair';
    }
  }
}

// ============================================
// Clear All
// ============================================

function clearAll() {
  state.originalSvgContent = null;
  state.parsedElements = [];
  state.animations = [];
  state.currentPath = [];
  state.zoom = 1;
  state.panOffset = { x: 0, y: 0 };
  state.nextGroupId = 1;
  state.selectedAnimations = new Set();
  
  elements.canvasContainer.innerHTML = '';
  elements.canvasWrapper.hidden = true;
  elements.uploadZone.hidden = false;
  elements.btnClear.disabled = true;
  elements.btnExport.disabled = true;
  elements.btnPlayPreview.disabled = true;
  elements.btnExportGif.disabled = true;
  elements.fileInput.value = '';
  
  updateAnimationsList();
  updatePreview();
}

// ============================================
// Initialize App
// ============================================

init();
