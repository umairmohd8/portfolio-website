// Register GSAP plugins
gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

// Global variables
let scene, camera, renderer, particles, mouse = { x: 0, y: 0 };
let cursor, cursorFollower;
let loadingComplete = false;
let morphingGeometry, floatingShapes = [];
let particleShapes = {
    sphere: [],
    cube: [],
    wave: []
};
let currentShape = 'sphere';
let transitionProgress = 0;

// Performance and capability detection
const deviceCapabilities = {
    isHighPerformance: false,
    supportsWebGL: false,
    isTouch: false,
    reducedMotion: false
};

// Initialize everything when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    detectDeviceCapabilities();
    initCustomCursor();
    initLoadingScreen();
    
    if (deviceCapabilities.supportsWebGL && !deviceCapabilities.reducedMotion) {
        initThreeJS();
        initShapeMorphing();
    } else {
        // Fallback for low-performance devices
        initStaticBackground();
    }
    
    initScrollAnimations();
    initMagneticButtons();
    initTiltCards();
    initTypewriterEffect();
    initScrollIndicator();
});

// Detect device capabilities for performance optimization
function detectDeviceCapabilities() {
    // Check for WebGL support
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    deviceCapabilities.supportsWebGL = !!gl;
    
    // Check for touch support
    deviceCapabilities.isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    
    // Check for reduced motion preference
    deviceCapabilities.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    
    // Performance heuristics
    const isHighDPI = window.devicePixelRatio > 1.5;
    const hasGoodConcurrency = navigator.hardwareConcurrency >= 4;
    const hasGoodMemory = navigator.deviceMemory >= 4;
    
    deviceCapabilities.isHighPerformance = hasGoodConcurrency && hasGoodMemory && !deviceCapabilities.isTouch;
    
    // Adjust animations based on capabilities
    if (deviceCapabilities.reducedMotion) {
        gsap.globalTimeline.timeScale(0);
        document.body.classList.add('reduced-motion');
    }
    
    if (!deviceCapabilities.isHighPerformance) {
        document.body.classList.add('low-performance');
    }
}

// Static background fallback for low-performance devices
function initStaticBackground() {
    const canvas = document.getElementById('three-canvas');
    canvas.style.background = 'radial-gradient(circle at 30% 70%, rgba(113, 90, 90, 0.1) 0%, transparent 50%)';
}

// Custom Cursor
function initCustomCursor() {
    cursor = document.getElementById('cursor');
    cursorFollower = document.getElementById('cursor-follower');
    
    // Track mouse movement
    document.addEventListener('mousemove', (e) => {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        
        gsap.to(cursor, { x: e.clientX, y: e.clientY, duration: 0 });
        gsap.to(cursorFollower, { x: e.clientX, y: e.clientY, duration: 0.1 });
    });
    
    // Cursor interactions
    const hoverElements = document.querySelectorAll('a, button, [data-tilt], .project');
    hoverElements.forEach(el => {
        el.addEventListener('mouseenter', () => {
            cursor.classList.add('cursor-hover');
            cursorFollower.classList.add('cursor-hover');
        });
        el.addEventListener('mouseleave', () => {
            cursor.classList.remove('cursor-hover');
            cursorFollower.classList.remove('cursor-hover');
        });
    });
}

// Loading Screen
function initLoadingScreen() {
    const loadingScreen = document.getElementById('loading-screen');
    const loadingBar = document.querySelector('.loading-bar');
    const loadingLetters = document.querySelectorAll('.loading-letter');
    
    // Animate loading letters
    gsap.fromTo(loadingLetters, 
        { y: 100, opacity: 0 },
        { 
            y: 0, 
            opacity: 1, 
            duration: 0.8,
            stagger: 0.1,
            ease: "power3.out"
        }
    );
    
    // Animate loading bar
    gsap.to(loadingBar, {
        width: '100%',
        duration: 2,
        ease: "power2.inOut",
        onComplete: () => {
            gsap.to(loadingScreen, {
                y: '-100%',
                duration: 1,
                ease: "power3.inOut",
                onComplete: () => {
                    loadingScreen.style.display = 'none';
                    loadingComplete = true;
                    initPageAnimations();
                }
            });
        }
    });
}

// Three.js 3D Background
function initThreeJS() {
    const canvas = document.getElementById('three-canvas');
    
    // Scene setup
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    
    // Create particle system
    createParticleSystem();
    
    camera.position.z = 5;
    
    // Animation loop
    animate();
    
    // Handle resize
    window.addEventListener('resize', onWindowResize);
}

function createParticleSystem() {
    const particleCount = 150;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    
    // Generate initial positions and create shape target positions
    generateShapePositions(particleCount);
    
    for (let i = 0; i < particleCount * 3; i += 3) {
        // Start with sphere positions
        positions[i] = particleShapes.sphere[i];
        positions[i + 1] = particleShapes.sphere[i + 1];
        positions[i + 2] = particleShapes.sphere[i + 2];
        
        // Create colors based on position using new solid palette
        const normalizedY = (positions[i + 1] + 5) / 10;
        colors[i] = (55/255) + normalizedY * ((113/255) - (55/255));
        colors[i + 1] = (53/255) + normalizedY * ((90/255) - (53/255));
        colors[i + 2] = (62/255) + normalizedY * ((90/255) - (62/255));
    }
    
    // Generate random sizes for particles
    for (let i = 0; i < particleCount; i++) {
        sizes[i] = Math.random() * 0.05 + 0.02;
    }
    
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    
    // Create custom shader material for better control
    const material = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 },
            mousePosition: { value: new THREE.Vector2(0, 0) },
            morphProgress: { value: 0 }
        },
        vertexShader: `
            attribute float size;
            uniform float time;
            uniform vec2 mousePosition;
            uniform float morphProgress;
            varying vec3 vColor;
            
            void main() {
                vColor = color;
                
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                
                // Add wave motion
                mvPosition.x += sin(time * 2.0 + position.y * 0.5) * 0.3;
                mvPosition.y += cos(time * 1.5 + position.x * 0.5) * 0.2;
                
                gl_PointSize = size * (300.0 / -mvPosition.z);
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
        fragmentShader: `
            uniform float time;
            varying vec3 vColor;
            
            void main() {
                vec2 center = gl_PointCoord - vec2(0.5);
                float dist = length(center);
                
                // Create circular particles with soft edges
                float alpha = 1.0 - smoothstep(0.0, 0.5, dist);
                
                // Add pulsing effect
                alpha *= 0.8 + 0.2 * sin(time * 3.0);
                
                gl_FragColor = vec4(vColor, alpha);
            }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending
    });
    
    particles = new THREE.Points(geometry, material);
    scene.add(particles);
}

function generateShapePositions(particleCount) {
    // Generate sphere positions
    for (let i = 0; i < particleCount * 3; i += 3) {
        const radius = 2 + Math.random() * 1;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos((Math.random() - 0.5) * 2);
        
        particleShapes.sphere[i] = radius * Math.sin(phi) * Math.cos(theta);
        particleShapes.sphere[i + 1] = radius * Math.sin(phi) * Math.sin(theta);
        particleShapes.sphere[i + 2] = radius * Math.cos(phi);
    }
    
    // Generate cube positions
    for (let i = 0; i < particleCount * 3; i += 3) {
        const size = 3;
        particleShapes.cube[i] = (Math.random() - 0.5) * size;
        particleShapes.cube[i + 1] = (Math.random() - 0.5) * size;
        particleShapes.cube[i + 2] = (Math.random() - 0.5) * size;
        
        // Push particles to cube faces
        const face = Math.floor(Math.random() * 6);
        const halfSize = size / 2;
        if (face === 0) particleShapes.cube[i] = halfSize;
        else if (face === 1) particleShapes.cube[i] = -halfSize;
        else if (face === 2) particleShapes.cube[i + 1] = halfSize;
        else if (face === 3) particleShapes.cube[i + 1] = -halfSize;
        else if (face === 4) particleShapes.cube[i + 2] = halfSize;
        else particleShapes.cube[i + 2] = -halfSize;
    }
    
    // Generate wave positions
    for (let i = 0; i < particleCount * 3; i += 3) {
        const x = (Math.random() - 0.5) * 8;
        const z = (Math.random() - 0.5) * 8;
        const y = Math.sin(x * 0.5) * Math.cos(z * 0.3) * 2;
        
        particleShapes.wave[i] = x;
        particleShapes.wave[i + 1] = y;
        particleShapes.wave[i + 2] = z;
    }
}

function animate() {
    requestAnimationFrame(animate);
    
    if (particles && particles.material.uniforms) {
        const time = Date.now() * 0.001;
        
        // Update shader uniforms
        particles.material.uniforms.time.value = time;
        particles.material.uniforms.mousePosition.value.set(mouse.x, mouse.y);
        
        // Slow rotation
        particles.rotation.x += 0.0005;
        particles.rotation.y += 0.001;
        
        // Handle morphing between shapes
        updateParticleMorphing(time);
        
        // Mouse interaction
        const positions = particles.geometry.attributes.position.array;
        const colors = particles.geometry.attributes.color.array;
        
        for (let i = 0; i < positions.length; i += 3) {
            const distance = Math.sqrt(
                Math.pow(positions[i] - mouse.x * 2, 2) +
                Math.pow(positions[i + 1] - mouse.y * 2, 2)
            );
            
            // Gentle mouse repulsion
            if (distance < 2) {
                const force = (2 - distance) / 2;
                const dx = positions[i] - mouse.x * 2;
                const dy = positions[i + 1] - mouse.y * 2;
                positions[i] += dx * force * 0.01;
                positions[i + 1] += dy * force * 0.01;
            }
            
            // Dynamic colors with subtle time-based variation
            const normalizedY = (positions[i + 1] + 5) / 10;
            const timeOffset = time + (i / 100);
            const baseR = (55/255) + normalizedY * ((113/255) - (55/255));
            const baseG = (53/255) + normalizedY * ((90/255) - (53/255));
            const baseB = (62/255) + normalizedY * ((90/255) - (62/255));
            colors[i] = baseR + Math.sin(timeOffset) * 0.03;
            colors[i + 1] = baseG + Math.cos(timeOffset * 0.7) * 0.03;
            colors[i + 2] = baseB + Math.sin(timeOffset * 1.3) * 0.03;
        }
        
        particles.geometry.attributes.position.needsUpdate = true;
        particles.geometry.attributes.color.needsUpdate = true;
    }
    
    // Animate floating shapes
    animateFloatingShapes();
    
    renderer.render(scene, camera);
}

function updateParticleMorphing(time) {
    // Determine which shapes to morph between based on time
    const morphSpeed = 0.3;
    const shapeCycle = Math.floor(time * morphSpeed) % 3;
    const shapeNames = ['sphere', 'cube', 'wave'];
    const currentShapeName = shapeNames[shapeCycle];
    const nextShapeName = shapeNames[(shapeCycle + 1) % 3];
    
    const morphProgress = (time * morphSpeed) % 1;
    
    if (particleShapes[currentShapeName] && particleShapes[nextShapeName]) {
        const positions = particles.geometry.attributes.position.array;
        
        for (let i = 0; i < positions.length; i += 3) {
            // Smooth interpolation between shapes
            const easedProgress = easeInOutCubic(morphProgress);
            
            positions[i] = lerp(
                particleShapes[currentShapeName][i],
                particleShapes[nextShapeName][i],
                easedProgress
            );
            positions[i + 1] = lerp(
                particleShapes[currentShapeName][i + 1],
                particleShapes[nextShapeName][i + 1],
                easedProgress
            );
            positions[i + 2] = lerp(
                particleShapes[currentShapeName][i + 2],
                particleShapes[nextShapeName][i + 2],
                easedProgress
            );
        }
    }
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Initialize shape morphing system
function initShapeMorphing() {
    // Add floating geometric shapes
    createFloatingShapes();
    
    // Set up scroll-triggered shape changes
    ScrollTrigger.create({
        trigger: "#work",
        start: "top center",
        onEnter: () => morphToShape('cube'),
        onLeaveBack: () => morphToShape('sphere')
    });
    
    ScrollTrigger.create({
        trigger: "#contact",
        start: "top center",
        onEnter: () => morphToShape('wave'),
        onLeaveBack: () => morphToShape('cube')
    });
}

function createFloatingShapes() {
    // Create floating geometric shapes
    const shapes = [
        { geometry: new THREE.TetrahedronGeometry(0.3), position: [-3, 2, -2] },
        { geometry: new THREE.OctahedronGeometry(0.25), position: [3, -1, -1] },
        { geometry: new THREE.IcosahedronGeometry(0.2), position: [-2, -2, -3] },
        { geometry: new THREE.BoxGeometry(0.4, 0.4, 0.4), position: [2.5, 3, -2.5] }
    ];
    
    shapes.forEach((shapeData, index) => {
        const material = new THREE.MeshBasicMaterial({
            color: index % 2 === 0 ? 0x44444E : 0x715A5A,
            wireframe: true,
            transparent: true,
            opacity: 0.6
        });
        
        const mesh = new THREE.Mesh(shapeData.geometry, material);
        mesh.position.set(...shapeData.position);
        
        // Add rotation data
        mesh.userData = {
            rotationSpeed: {
                x: (Math.random() - 0.5) * 0.02,
                y: (Math.random() - 0.5) * 0.02,
                z: (Math.random() - 0.5) * 0.02
            },
            floatOffset: Math.random() * Math.PI * 2,
            floatAmplitude: 0.3 + Math.random() * 0.5
        };
        
        floatingShapes.push(mesh);
        scene.add(mesh);
    });
}

function animateFloatingShapes() {
    const time = Date.now() * 0.001;
    
    floatingShapes.forEach(shape => {
        // Rotation
        shape.rotation.x += shape.userData.rotationSpeed.x;
        shape.rotation.y += shape.userData.rotationSpeed.y;
        shape.rotation.z += shape.userData.rotationSpeed.z;
        
        // Floating motion
        const floatY = Math.sin(time * 2 + shape.userData.floatOffset) * shape.userData.floatAmplitude;
        shape.position.y += floatY * 0.01;
        
        // Gentle mouse interaction
        const mouseInfluence = 0.3;
        const dx = mouse.x * 2 - shape.position.x;
        const dy = mouse.y * 2 - shape.position.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < 3) {
            shape.position.x += dx * mouseInfluence * 0.01;
            shape.position.y += dy * mouseInfluence * 0.01;
        }
    });
}

function morphToShape(shapeName) {
    currentShape = shapeName;
    // This function can be expanded to trigger immediate morphing
}

// Page Animations (after loading)
function initPageAnimations() {
    // Hero section animations
    gsap.fromTo('.hero-word', 
        { y: 100, opacity: 0 },
        { 
            y: 0, 
            opacity: 1, 
            duration: 1.2,
            stagger: 0.2,
            ease: "power3.out"
        }
    );
    
    gsap.fromTo('.tagline-text', 
        { opacity: 0 },
        { 
            opacity: 1, 
            duration: 0.8,
            delay: 0.5
        }
    );
    
    gsap.fromTo('.cta-button', 
        { y: 50, opacity: 0, scale: 0.8 },
        { 
            y: 0, 
            opacity: 1, 
            scale: 1,
            duration: 0.8,
            delay: 1,
            ease: "back.out(1.7)"
        }
    );
    
    gsap.fromTo('.scroll-indicator', 
        { y: 30, opacity: 0 },
        { 
            y: 0, 
            opacity: 1, 
            duration: 0.8,
            delay: 1.5
        }
    );
}

// Scroll-driven animations
function initScrollAnimations() {
    // Advanced section reveal animations with staggered elements
    gsap.utils.toArray('section').forEach((section, index) => {
        if (index === 0) return; // Skip hero section
        
        // Create timeline for each section
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: section,
                start: "top 85%",
                end: "bottom 20%",
                toggleActions: "play none none reverse"
            }
        });
        
        // Animate section container
        tl.fromTo(section, 
            { y: 60, opacity: 0, scale: 0.95 },
            { y: 0, opacity: 1, scale: 1, duration: 0.8, ease: "power3.out" }
        );
        
        // Animate child elements with stagger
        const childElements = section.querySelectorAll('h2, p, .project, .contact-link');
        if (childElements.length > 0) {
            tl.fromTo(childElements,
                { y: 30, opacity: 0 },
                { y: 0, opacity: 1, duration: 0.6, stagger: 0.1, ease: "power2.out" },
                "-=0.4"
            );
        }
    });
    
    // Enhanced project cards with complex animations
    gsap.utils.toArray('.project').forEach((project, index) => {
        const tl = gsap.timeline({
            scrollTrigger: {
                trigger: project,
                start: "top 90%",
                end: "bottom 10%",
                toggleActions: "play none none reverse"
            }
        });
        
        // Main card animation
        tl.fromTo(project, 
            { y: 100, opacity: 0, scale: 0.8, rotationY: 15 },
            { y: 0, opacity: 1, scale: 1, rotationY: 0, duration: 0.8, ease: "power3.out" }
        );
        
        // Animate tech tags
        const techTags = project.querySelectorAll('.tech-tag');
        if (techTags.length > 0) {
            tl.fromTo(techTags,
                { scale: 0, opacity: 0 },
                { scale: 1, opacity: 1, duration: 0.4, stagger: 0.05, ease: "back.out(1.7)" },
                "-=0.4"
            );
        }
        
        // Animate stats with counter effect and visualizations
        const statNumbers = project.querySelectorAll('.stat-number');
        statNumbers.forEach(stat => {
            ScrollTrigger.create({
                trigger: stat,
                start: "top 80%",
                onEnter: () => {
                    animateCounter(stat);
                    animateStatVisualization(stat);
                }
            });
        });
        
        // Add morphing effect to project hover background
        const hoverBg = project.querySelector('.project-hover-bg');
        if (hoverBg) {
            tl.set(hoverBg, { scale: 0.5, opacity: 0 }, 0);
        }
    });
    
    // Stats counter animation
    gsap.utils.toArray('.stat-number').forEach(stat => {
        ScrollTrigger.create({
            trigger: stat,
            start: "top 80%",
            onEnter: () => animateCounter(stat)
        });
    });
    
    // Advanced parallax effects
    gsap.to('#three-canvas', {
        yPercent: -30,
        ease: "none",
        scrollTrigger: {
            trigger: 'body',
            start: "top bottom",
            end: "bottom top",
            scrub: 1
        }
    });
    
    // Parallax for floating shapes
    gsap.to('.morphing-background', {
        yPercent: -20,
        ease: "none",
        scrollTrigger: {
            trigger: 'body',
            start: "top bottom",
            end: "bottom top",
            scrub: 2
        }
    });
    
    // Text reveal animations with split text effect
    gsap.utils.toArray('h2').forEach(heading => {
        const text = heading.textContent;
        const words = text.split(' ');
        heading.innerHTML = words.map(word => `<span class="word">${word}</span>`).join(' ');
        
        gsap.fromTo(heading.querySelectorAll('.word'),
            { y: 50, opacity: 0, skewY: 10 },
            {
                y: 0,
                opacity: 1,
                skewY: 0,
                duration: 0.8,
                stagger: 0.1,
                ease: "power3.out",
                scrollTrigger: {
                    trigger: heading,
                    start: "top 80%"
                }
            }
        );
    });
    
    // Add magnetic field effect to the entire page
    initMagneticField();
}

// Enhanced magnetic buttons with field effects
function initMagneticButtons() {
    const magneticElements = document.querySelectorAll('[data-magnetic], .project, .nav-link, .contact-link');
    
    magneticElements.forEach(element => {
        element.addEventListener('mousemove', (e) => {
            const rect = element.getBoundingClientRect();
            const x = e.clientX - rect.left - rect.width / 2;
            const y = e.clientY - rect.top - rect.height / 2;
            const strength = element.dataset.magnetic ? 0.4 : 0.15;
            
            gsap.to(element, {
                x: x * strength,
                y: y * strength,
                rotation: x * 0.05,
                duration: 0.4,
                ease: "power2.out"
            });
            
            // Add glow effect for magnetic elements
            if (element.dataset.magnetic) {
                gsap.to(element, {
                    boxShadow: `0 0 30px rgba(68, 68, 78, 0.3)`,
                    duration: 0.3
                });
            }
        });
        
        element.addEventListener('mouseleave', () => {
            gsap.to(element, {
                x: 0,
                y: 0,
                rotation: 0,
                boxShadow: "0 0 0px rgba(68, 68, 78, 0)",
                duration: 0.8,
                ease: "elastic.out(1, 0.4)"
            });
        });
        
        // Enhanced ripple effect
        element.addEventListener('click', (e) => {
            const ripple = element.querySelector('.cta-ripple');
            if (ripple) {
                const rect = element.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                
                gsap.set(ripple, {
                    left: x,
                    top: y,
                    scale: 0,
                    opacity: 1
                });
                
                gsap.to(ripple, {
                    scale: 6,
                    opacity: 0,
                    duration: 0.8,
                    ease: "power3.out"
                });
            }
        });
    });
}

// Global magnetic field effect
function initMagneticField() {
    const magneticField = document.createElement('div');
    magneticField.className = 'magnetic-field';
    document.body.appendChild(magneticField);
    
    document.addEventListener('mousemove', (e) => {
        const { clientX: x, clientY: y } = e;
        
        // Update mouse position for global effects
        gsap.to(magneticField, {
            x: x - 25,
            y: y - 25,
            duration: 0.3,
            ease: "power2.out"
        });
        
        // Influence nearby elements
        const elements = document.querySelectorAll('.project, .tech-tag, .nav-icon');
        elements.forEach(el => {
            const rect = el.getBoundingClientRect();
            const elCenterX = rect.left + rect.width / 2;
            const elCenterY = rect.top + rect.height / 2;
            const distance = Math.sqrt(Math.pow(x - elCenterX, 2) + Math.pow(y - elCenterY, 2));
            
            if (distance < 200) {
                const influence = (200 - distance) / 200;
                const moveX = (x - elCenterX) * influence * 0.1;
                const moveY = (y - elCenterY) * influence * 0.1;
                
                gsap.to(el, {
                    x: moveX,
                    y: moveY,
                    scale: 1 + influence * 0.05,
                    duration: 0.3,
                    ease: "power2.out"
                });
            } else {
                gsap.to(el, {
                    x: 0,
                    y: 0,
                    scale: 1,
                    duration: 0.5,
                    ease: "power2.out"
                });
            }
        });
    });
}

// Tilt effect for project cards
function initTiltCards() {
    const tiltCards = document.querySelectorAll('[data-tilt]');
    
    tiltCards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            const rotateX = (y - centerY) / 4;
            const rotateY = (centerX - x) / 4;
            
            gsap.to(card, {
                rotateX: rotateX,
                rotateY: rotateY,
                transformPerspective: 1000,
                duration: 0.3,
                ease: "power2.out"
            });
            
            gsap.to(card.querySelector('.project-hover-bg'), {
                opacity: 0.1,
                scale: 1.1,
                duration: 0.3
            });
        });
        
        card.addEventListener('mouseleave', () => {
            gsap.to(card, {
                rotateX: 0,
                rotateY: 0,
                duration: 0.5,
                ease: "power2.out"
            });
            
            gsap.to(card.querySelector('.project-hover-bg'), {
                opacity: 0,
                scale: 1,
                duration: 0.3
            });
        });
    });
}

// Typewriter effect
function initTypewriterEffect() {
    const tagline = document.querySelector('.tagline');
    const text = tagline.getAttribute('data-text');
    const textElement = tagline.querySelector('.tagline-text');
    
    setTimeout(() => {
        let index = 0;
        const typeInterval = setInterval(() => {
            textElement.textContent = text.substring(0, index);
            index++;
            
            if (index > text.length) {
                clearInterval(typeInterval);
            }
        }, 50);
    }, 1500);
}

// Scroll indicator (now handled by SVG animations)
function initScrollIndicator() {
    // SVG animations are handled in HTML, add any additional JS interactions here
    const scrollIndicator = document.querySelector('.scroll-indicator');
    
    // Optional: Add scroll-based fade out
    ScrollTrigger.create({
        trigger: "#about",
        start: "top 90%",
        onEnter: () => {
            gsap.to(scrollIndicator, { opacity: 0, duration: 0.5 });
        },
        onLeaveBack: () => {
            gsap.to(scrollIndicator, { opacity: 1, duration: 0.5 });
        }
    });
}

// Counter animation
function animateCounter(element) {
    const target = element.textContent;
    const isNumber = /^\d+/.test(target);
    
    if (isNumber) {
        const num = parseInt(target.replace(/\D/g, ''));
        const suffix = target.replace(/[\d,]/g, '');
        
        gsap.fromTo(element, 
            { textContent: 0 },
            {
                textContent: num,
                duration: 2,
                ease: "power2.out",
                snap: { textContent: 1 },
                onUpdate: function() {
                    element.textContent = Math.floor(this.targets()[0].textContent).toLocaleString() + suffix;
                }
            }
        );
    }
}

// Data visualization animations
function animateStatVisualization(statElement) {
    const statContainer = statElement.closest('.stat');
    if (!statContainer) return;
    
    // Animate circular progress
    const progressCircle = statContainer.querySelector('.stat-progress');
    if (progressCircle) {
        const progress = parseInt(progressCircle.dataset.progress) || 95;
        const circumference = 2 * Math.PI * 25; // radius = 25
        const offset = circumference - (progress / 100) * circumference;
        
        gsap.to(progressCircle, {
            strokeDashoffset: offset,
            duration: 2,
            ease: "power2.out",
            delay: 0.5
        });
    }
    
    // Animate progress bar
    const progressBar = statContainer.querySelector('.stat-bar');
    if (progressBar) {
        const progress = parseInt(progressBar.dataset.progress) || 70;
        
        gsap.to(progressBar, {
            attr: { width: (progress / 100) * 40 },
            duration: 2,
            ease: "power2.out",
            delay: 0.5
        });
    }
    
    // Animate team dots
    const dotsContainer = statContainer.querySelector('.stat-dots');
    if (dotsContainer) {
        // Create dots for teams
        const teamCount = 15;
        const dotsPerRow = 5;
        const rows = Math.ceil(teamCount / dotsPerRow);
        
        for (let i = 0; i < teamCount; i++) {
            const row = Math.floor(i / dotsPerRow);
            const col = i % dotsPerRow;
            const x = 15 + col * 6;
            const y = 25 + row * 6;
            
            const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            dot.setAttribute("cx", x);
            dot.setAttribute("cy", y);
            dot.setAttribute("r", "2");
            dot.setAttribute("fill", "#44444E");
            dot.setAttribute("opacity", "0");
            
            dotsContainer.appendChild(dot);
            
            gsap.to(dot, {
                opacity: 0.7,
                duration: 0.3,
                delay: 0.5 + i * 0.1,
                ease: "power2.out"
            });
        }
    }
}

// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            gsap.to(window, {
                scrollTo: target,
                duration: 1.5,
                ease: "power2.inOut"
            });
        }
    });
});

// Enhanced Performance Optimization System
class PerformanceManager {
    constructor() {
        this.isLowPerformanceDevice = this.detectLowPerformanceDevice();
        this.isTouchDevice = this.detectTouchDevice();
        this.prefersReducedMotion = this.detectReducedMotionPreference();
        this.isLowBattery = false;
        
        this.init();
    }
    
    detectLowPerformanceDevice() {
        // Check hardware concurrency (CPU cores)
        const cores = navigator.hardwareConcurrency || 4;
        
        // Check memory (if available)
        const memory = navigator.deviceMemory || 4;
        
        // Check if it's a mobile device with limited resources
        const isMobile = /Android|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        
        return cores <= 4 || memory <= 4 || (isMobile && window.innerWidth <= 768);
    }
    
    detectTouchDevice() {
        return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    }
    
    detectReducedMotionPreference() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    
    init() {
        // Apply performance optimizations based on device capabilities
        if (this.prefersReducedMotion) {
            this.disableAnimations();
        } else if (this.isLowPerformanceDevice) {
            this.optimizeForLowPerformance();
        }
        
        // Monitor battery status
        if ('getBattery' in navigator) {
            navigator.getBattery().then(battery => {
                this.monitorBattery(battery);
            });
        }
        
        // Listen for preference changes
        window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
            if (e.matches) {
                this.disableAnimations();
            } else {
                this.enableAnimations();
            }
        });
    }
    
    disableAnimations() {
        gsap.globalTimeline.timeScale(0);
        document.body.classList.add('reduced-motion');
        
        // Stop Three.js animations
        if (window.particleSystem && window.particleSystem.isActive) {
            window.particleSystem.isActive = false;
        }
    }
    
    enableAnimations() {
        gsap.globalTimeline.timeScale(1);
        document.body.classList.remove('reduced-motion');
        
        // Resume Three.js animations
        if (window.particleSystem) {
            window.particleSystem.isActive = true;
        }
    }
    
    optimizeForLowPerformance() {
        document.body.classList.add('low-performance');
        
        // Reduce particle count
        if (window.particleSystem) {
            const currentCount = window.particleSystem.geometry.attributes.position.count;
            window.particleSystem.geometry.setDrawRange(0, Math.min(currentCount, 1000));
        }
        
        // Slow down animations
        gsap.globalTimeline.timeScale(0.7);
        
        // Reduce floating shapes
        const floatingShapes = document.querySelectorAll('.floating-shape');
        floatingShapes.forEach((shape, index) => {
            if (index > 2) shape.style.display = 'none';
        });
    }
    
    monitorBattery(battery) {
        const updateBatteryStatus = () => {
            const wasLowBattery = this.isLowBattery;
            this.isLowBattery = battery.level < 0.2 && !battery.charging;
            
            if (this.isLowBattery !== wasLowBattery) {
                if (this.isLowBattery) {
                    document.body.classList.add('low-battery');
                    this.optimizeForBattery();
                } else {
                    document.body.classList.remove('low-battery');
                    this.restoreFromBatteryOptimization();
                }
            }
        };
        
        battery.addEventListener('chargingchange', updateBatteryStatus);
        battery.addEventListener('levelchange', updateBatteryStatus);
        updateBatteryStatus();
    }
    
    optimizeForBattery() {
        // Pause non-essential animations
        gsap.globalTimeline.timeScale(0.3);
        
        // Reduce Three.js rendering
        if (window.particleSystem) {
            window.particleSystem.material.transparent = false;
            window.particleSystem.material.opacity = 0.3;
        }
    }
    
    restoreFromBatteryOptimization() {
        if (!this.prefersReducedMotion && !this.isLowPerformanceDevice) {
            gsap.globalTimeline.timeScale(1);
        }
        
        if (window.particleSystem) {
            window.particleSystem.material.transparent = true;
            window.particleSystem.material.opacity = 1;
        }
    }
}

// Initialize performance management
const performanceManager = new PerformanceManager();