const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const spiderImg = document.getElementById('spider-img');

let width, height;

// configuration
const config = {
    friction: 0.99,
    gravity: 0.2,
    stiffness: 6,
    mousePush: 0.4,
    mouseRadius: 35,
    cols: 50,
    rows: 35,
    spacing: 15
};

// State
let isSpiderMode = false;
let canInteract = false; 
const colorPalette = ['#eee', '#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6'];
let colorIndex = 0;

// Slideshow State
let isSlideshowActive = false;
let slideshowInterval = null;

// List of slideshow images
const slideshowImages = [
    'images/apolocheese.png', 'images/bingus.webp', 'images/bingushoodie.webp',
    'images/chadt.jpeg', 'images/doge.jpg', 'images/floppa.jpg',
    'images/sogga.webp', 'images/soggycat.webp', 'images/sunnycat.jpeg',
    'images/floppa.webp'
];

// Pool of images currently available to be picked
let availableImages = [];

const bounce = 0.9;
const tearSensitivity = 60;

// Arrays
const points = [];
const constraints = [];
const spiders = []; 
const mouse = { x: 0, y: 0, px: 0, py: 0, down: false, button: 0 };

// Classes

class Spider {
    constructor(x, y, targetX, targetY) {
        this.x = x;
        this.y = y;
        this.baseRadius = 40; 
        this.radius = 40;
        
        const frames = 50; 
        this.lifeTime = 0;
        this.impactTime = frames;

        this.vx = (targetX - x) / frames;
        const dy = targetY - y;
        this.vy = (dy - (0.5 * config.gravity * frames * frames)) / frames;
        
        this.angle = 0;
        this.spinSpeed = (Math.random() - 0.5) * 0.2;
    }

    update() {
        this.lifeTime++;

        this.x += this.vx;
        this.y += this.vy;
        this.vy += config.gravity; 
        this.angle += this.spinSpeed;

        const progress = Math.min(1, this.lifeTime / this.impactTime);
        const scale = 1.5 - (progress * 0.9); 
        this.radius = this.baseRadius * scale;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.drawImage(spiderImg, -this.radius, -this.radius, this.radius * 2, this.radius * 2);
        ctx.restore();
    }
}

class Point {
    constructor(x, y, pinned = false) {
        this.x = x;
        this.y = y;
        this.oldx = x;
        this.oldy = y;
        this.pinned = pinned;
    }

    update() {
        if (this.pinned) return;
        const vx = (this.x - this.oldx) * config.friction;
        const vy = (this.y - this.oldy) * config.friction;
        this.oldx = this.x;
        this.oldy = this.y;
        this.x += vx;
        this.y += vy;
        this.y += config.gravity;
    }

    constrain() {
        if (this.pinned) return;
        if (this.x > width) { this.x = width; this.oldx = this.x + (this.x - this.oldx) * bounce; }
        else if (this.x < 0) { this.x = 0; this.oldx = this.x + (this.x - this.oldx) * bounce; }
        if (this.y > height) { this.y = height; this.oldy = this.y + (this.y - this.oldy) * bounce; }
        else if (this.y < 0) { this.y = 0; this.oldy = this.y + (this.y - this.oldy) * bounce; }
    }
}

class Stick {
    constructor(p1, p2, spacing) {
        this.p1 = p1;
        this.p2 = p2;
        this.length = spacing;
    }

    update() {
        const dx = this.p2.x - this.p1.x;
        const dy = this.p2.y - this.p1.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        if (!isSpiderMode && dist > tearSensitivity) {
            constraints.splice(constraints.indexOf(this), 1);
            return;
        }

        const diff = this.length - dist;
        const percent = diff / dist / 2;
        const offsetX = dx * percent;
        const offsetY = dy * percent;

        if (!this.p1.pinned) { this.p1.x -= offsetX; this.p1.y -= offsetY; }
        if (!this.p2.pinned) { this.p2.x += offsetX; this.p2.y += offsetY; }
    }
}

// setup
function init() {
    resize();
    points.length = 0;
    constraints.length = 0;
    spiders.length = 0;

    canInteract = false;
    setTimeout(() => {
        mouse.px = mouse.x;
        mouse.py = mouse.y;
        canInteract = true; 
    }, 400); 

    const currentSpacing = config.cols >= 100 ? 7 : 15;
    const startX = (width - config.cols * currentSpacing) / 2;
    const startY = 30;

    for (let y = 0; y < config.rows; y++) {
        for (let x = 0; x < config.cols; x++) {
            const pinned = y === 0;
            points.push(new Point(startX + x * currentSpacing, startY + y * currentSpacing, pinned));
        }
    }

    for (let y = 0; y < config.rows; y++) {
        for (let x = 0; x < config.cols; x++) {
            if (x < config.cols - 1) constraints.push(new Stick(points[y*config.cols+x], points[y*config.cols+x+1], currentSpacing));
            if (y < config.rows - 1) constraints.push(new Stick(points[y*config.cols+x], points[(y+1)*config.cols+x], currentSpacing));
        }
    }
}

function update() {
    ctx.clearRect(0, 0, width, height);

    for (const p of points) { p.update(); p.constrain(); }
    
    for (let i = 0; i < config.stiffness; i++) {
        for (const c of constraints) c.update();
    }
    
    for (let i = spiders.length - 1; i >= 0; i--) {
        const s = spiders[i];
        s.update();
        s.draw();

        if (s.y > height + 200 || s.x < -100 || s.x > width + 100) {
            spiders.splice(i, 1);
            continue;
        }

        if (s.lifeTime >= s.impactTime - 5) {
            let hit = false;
            
            for (const p of points) {
                const dx = p.x - s.x;
                const dy = p.y - s.y;
                const dist = Math.sqrt(dx*dx + dy*dy);
                
                if (dist < s.radius + 5) {
                    hit = true;
                    const angle = Math.atan2(dy, dx);
                    const force = (s.radius + 5) - dist;
                    p.x += Math.cos(angle) * force;
                    p.y += Math.sin(angle) * force;
                    p.oldx -= Math.cos(angle) * 1.5; 
                    p.oldy -= Math.sin(angle) * 1.5;
                }
            }

            if (hit) {
                s.vy *= -0.6; 
                s.vx += (Math.random() - 0.5) * 2;
                s.y += 5; 
            }
        }
    }

    handleMouse();

    // draw clotch
    ctx.strokeStyle = colorPalette[colorIndex];
    ctx.lineWidth = config.cols >= 100 ? 0.5 : 1; 
    
    // Add Drop Shadow to cloth so it stands out against background
    ctx.shadowColor = 'black';
    ctx.shadowBlur = 3; 
    
    ctx.beginPath();
    for (const c of constraints) {
        ctx.moveTo(c.p1.x, c.p1.y);
        ctx.lineTo(c.p2.x, c.p2.y);
    }
    ctx.stroke();

    // Remove shadow for other elements
    ctx.shadowBlur = 0;

    requestAnimationFrame(update);
}

function handleMouse() {
    if (!canInteract) {
        mouse.px = mouse.x;
        mouse.py = mouse.y;
        return;
    }

    const mouseVx = mouse.x - mouse.px;
    const mouseVy = mouse.y - mouse.py;
    mouse.px = mouse.x;
    mouse.py = mouse.y;

    if (!isSpiderMode) {
        for (const p of points) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const dist = Math.sqrt(dx*dx + dy*dy);

            if (dist < config.mouseRadius) {
                if (Math.abs(mouseVx) > 1 || Math.abs(mouseVy) > 1) {
                    p.oldx -= mouseVx * config.mousePush;
                    p.oldy -= mouseVy * config.mousePush;
                }
            }
        }
    }

    if (!isSpiderMode && mouse.down && mouse.button === 2) {
        for (let i = constraints.length - 1; i >= 0; i--) {
            const c = constraints[i];
            const mx = (c.p1.x + c.p2.x) / 2;
            const my = (c.p1.y + c.p2.y) / 2;
            const dist = Math.sqrt((mx - mouse.x)**2 + (my - mouse.y)**2);
            if (dist < config.mouseRadius) constraints.splice(i, 1);
        }
    }
}

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

// slideshow functions

function spawnSlideImage() {
    const container = document.getElementById('slideshow-container');
    const img = document.createElement('img');
    
    // rng manipulator
    if (availableImages.length === 0) {
        availableImages = [...slideshowImages]; 
    }

    const randomIndex = Math.floor(Math.random() * availableImages.length);
    const randSrc = availableImages[randomIndex];

    availableImages.splice(randomIndex, 1);
    // rng manipulator ends here

    img.src = randSrc;
    img.className = 'floating-image';
    
    const randomBottom = 20 + Math.random() * 80;
    img.style.bottom = `${randomBottom}px`;
    
    container.appendChild(img);

    setTimeout(() => {
        img.remove();
    }, 15000);
}

function toggleSlideshow() {
    isSlideshowActive = !isSlideshowActive;
    const btn = document.getElementById('slide-btn');
    const container = document.getElementById('slideshow-container');

    if (isSlideshowActive) {
        btn.textContent = "Slideshow: ON";
        btn.classList.add('active');
        spawnSlideImage();
        slideshowInterval = setInterval(spawnSlideImage, 3500); 
    } else {
        btn.textContent = "Slideshow: OFF";
        btn.classList.remove('active');
        clearInterval(slideshowInterval);
        container.innerHTML = ''; 
    }
}

// UI listeners

const uiMap = {
    'gravity': 'val-gravity',
    'friction': 'val-friction',
    'stiffness': 'val-stiffness',
    'mousePush': 'val-mouse',     
    'mouseRadius': 'val-radius'   
};

for (const [inputId, displayId] of Object.entries(uiMap)) {
    const input = document.getElementById(inputId);
    const display = document.getElementById(displayId);
    if (input && display) {
        input.addEventListener('input', e => {
            config[inputId] = parseFloat(e.target.value);
            display.innerText = config[inputId];
        });
    }
}

document.querySelectorAll('.size-buttons button').forEach(btn => {
    btn.addEventListener('click', e => {
        document.querySelectorAll('.size-buttons button').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        config.cols = parseInt(e.target.dataset.cols);
        config.rows = parseInt(e.target.dataset.rows);
        init(); 
    });
});

document.getElementById('reset-btn').addEventListener('click', init);

document.getElementById('color-btn').addEventListener('click', () => {
    colorIndex = (colorIndex + 1) % colorPalette.length;
});

// Toggle background layer class
document.getElementById('bg-btn').addEventListener('click', () => {
    document.getElementById('background-layer').classList.toggle('visible');
});

document.getElementById('slide-btn').addEventListener('click', toggleSlideshow);

const spiderBtn = document.getElementById('spider-btn');
const instructions = document.getElementById('instructions');

spiderBtn.addEventListener('click', () => {
    isSpiderMode = !isSpiderMode;
    if (isSpiderMode) {
        spiderBtn.textContent = "Spider Mode: ON";
        spiderBtn.classList.add('active');
        instructions.innerHTML = "Click anywhere to SHOOT SPIDERS<br>(Net becomes unbreakable)";
        canvas.classList.add('spider-mode');
    } else {
        spiderBtn.textContent = "Spider Mode: OFF";
        spiderBtn.classList.remove('active');
        instructions.innerHTML = "Move mouse to PUSH<br>Right Click + Drag to CUT";
        canvas.classList.remove('spider-mode');
    }
});

window.addEventListener('resize', resize);
canvas.addEventListener('mousedown', e => { mouse.down = true; mouse.button = e.button; });
canvas.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('mouseup', e => {
    mouse.down = false;
    
    if (isSpiderMode && canInteract && e.button === 0) {
        const spawnX = width / 2;
        const spawnY = height + 50; 
        spiders.push(new Spider(spawnX, spawnY, mouse.x, mouse.y));
    }
});

init();
update();