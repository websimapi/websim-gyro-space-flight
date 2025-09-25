import * as THREE from 'three';
import { Controls } from './controls.js';

class SpaceFlightGame {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.spaceship = null;
        this.controls = null;
        
        this.gameState = 'start'; // 'start', 'playing', 'gameOver'
        this.speed = 0;
        this.baseSpeed = 0.1;
        this.acceleration = 0.0002;
        this.maxSpeed = 2;
        this.score = 0;
        
        this.obstacles = [];
        this.stars = [];
        this.obstacleSpawnRate = 0.02;
        this.obstacleSpeed = 0.05;
        this.cameraMode = 'third';
        this.worldZ = 0;              // Distance progressed forward
        this.chunkLength = 100;       // Length of each procedural chunk
        this.activeChunks = new Map(); // chunkIndex -> [obstacles]
        
        this.init();
    }
    
    async init() {
        this.setupScene();
        this.setupLighting();
        this.createSpaceship();
        this.createStarField();
        this.setupUI();
        
        this.controls = new Controls();
        
        this.animate();
    }
    
    setupScene() {
        const canvas = document.getElementById('gameCanvas');
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.Fog(0x000000, 10, 100);
        
        this.camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.set(0, 2, 5);
        
        this.renderer = new THREE.WebGLRenderer({ 
            canvas: canvas,
            antialias: false // Disable for better mobile performance
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x000000);
        
        window.addEventListener('resize', () => this.handleResize());
        const tap = () => { if (this.gameState === 'playing') this.toggleCamera(); };
        this.renderer.domElement.addEventListener('touchend', tap);
        this.renderer.domElement.addEventListener('click', tap);
    }
    
    setupLighting() {
        const ambientLight = new THREE.AmbientLight(0x404040, 0.4);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(0, 10, 5);
        this.scene.add(directionalLight);
    }
    
    createSpaceship() {
        const geometry = new THREE.ConeGeometry(0.3, 2, 8);
        const material = new THREE.MeshLambertMaterial({ color: 0x00ffff });
        this.spaceship = new THREE.Mesh(geometry, material);
        this.spaceship.position.set(0, 0, 0);
        this.spaceship.rotation.x = Math.PI / 2;
        this.scene.add(this.spaceship);
        
        // Add engine glow
        const engineGeometry = new THREE.SphereGeometry(0.1, 8, 8);
        const engineMaterial = new THREE.MeshBasicMaterial({ 
            color: 0xff4400,
            transparent: true,
            opacity: 0.8
        });
        this.engineGlow = new THREE.Mesh(engineGeometry, engineMaterial);
        this.engineGlow.position.set(0, 0, -1.2);
        this.spaceship.add(this.engineGlow);
    }
    
    createStarField() {
        const starsGeometry = new THREE.BufferGeometry();
        const starsMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1 });
        
        const starsVertices = [];
        for (let i = 0; i < 1000; i++) {
            const x = (Math.random() - 0.5) * 200;
            const y = (Math.random() - 0.5) * 200;
            const z = (Math.random() - 0.5) * 200;
            starsVertices.push(x, y, z);
        }
        
        starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starsVertices, 3));
        this.starField = new THREE.Points(starsGeometry, starsMaterial);
        this.scene.add(this.starField);
    }
    
    createObstacle() {
        const geometries = [
            new THREE.BoxGeometry(1, 1, 1),
            new THREE.SphereGeometry(0.8, 8, 8),
            new THREE.OctahedronGeometry(1)
        ];
        
        const geometry = geometries[Math.floor(Math.random() * geometries.length)];
        const material = new THREE.MeshLambertMaterial({ 
            color: new THREE.Color().setHSL(Math.random(), 0.7, 0.5)
        });
        
        const obstacle = new THREE.Mesh(geometry, material);
        // Position set by chunk generator
        
        obstacle.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI
        );
        
        obstacle.userData = {
            rotationSpeed: {
                x: (Math.random() - 0.5) * 0.02,
                y: (Math.random() - 0.5) * 0.02,
                z: (Math.random() - 0.5) * 0.02
            }
        };
        
        // Added to scene/arrays by chunk generator
        return obstacle;
    }
    
    updateObstacles() {
        // Ensure chunks ahead are generated and old ones are cleaned up
        const currentChunk = Math.floor(this.worldZ / this.chunkLength);
        for (let i = currentChunk; i <= currentChunk + 4; i++) if (!this.activeChunks.has(i)) this.generateChunk(i);
        this.cleanupChunks(currentChunk - 2);
        
        for (let i = this.obstacles.length - 1; i >= 0; i--) {
            const obstacle = this.obstacles[i];
            
            // Move obstacle towards spaceship
            obstacle.position.z += this.speed + this.obstacleSpeed;
            
            // Rotate obstacle
            obstacle.rotation.x += obstacle.userData.rotationSpeed.x;
            obstacle.rotation.y += obstacle.userData.rotationSpeed.y;
            obstacle.rotation.z += obstacle.userData.rotationSpeed.z;
            
            // Remove obstacles that are too close
            if (obstacle.position.z > 10) {
                this.scene.remove(obstacle);
                this.obstacles.splice(i, 1);
                continue;
            }
            
            // Check collision
            const distance = obstacle.position.distanceTo(this.spaceship.position);
            if (distance < 1.5) {
                this.gameOver();
                return;
            }
        }
        
        // Chunk system handles spawning; no random spawns here
    }
    
    updateSpaceship() {
        if (this.gameState !== 'playing') return;
        
        this.controls.update();
        
        const rotation = this.controls.getRotation();
        const yaw = this.controls.getYaw();
        const thrust = this.controls.getThrust();
        
        // Visual tilt only; prevent turning around
        this.spaceship.rotation.x = Math.PI/2 + rotation.x;
        this.spaceship.rotation.z = rotation.z;
        this.spaceship.rotation.y = THREE.MathUtils.clamp(yaw * 0.3, -0.25, 0.25);
        
        // Apply thrust to speed
        this.speed += thrust * 0.001;
        this.speed = Math.max(0.05, Math.min(this.maxSpeed, this.speed));
        
        // Automatic acceleration
        this.speed += this.acceleration;
        this.speed = Math.min(this.speed, this.maxSpeed);
        
        // Progress forward (used for chunking)
        this.worldZ += this.speed;
        
        // Update engine glow based on speed
        this.engineGlow.scale.setScalar(0.5 + this.speed * 0.5);
        this.engineGlow.material.opacity = 0.5 + this.speed * 0.3;
        
        // Strafe-only movement (no turning around)
        this.spaceship.position.x += yaw * this.speed * 0.25;
        const verticalInput = THREE.MathUtils.clamp(rotation.x, -0.5, 0.5);
        this.spaceship.position.y += verticalInput * this.speed * 0.05;
        this.spaceship.position.y += (0 - this.spaceship.position.y) * 0.02;
        
        // Keep spaceship in bounds
        this.spaceship.position.x = Math.max(-10, Math.min(10, this.spaceship.position.x));
        this.spaceship.position.y = Math.max(-10, Math.min(10, this.spaceship.position.y));
        
        // Update score
        this.score += this.speed;
    }
    
    updateStarField() {
        this.starField.rotation.z += 0.0002;
        
        // Move stars towards camera for warp effect
        const positions = this.starField.geometry.attributes.position.array;
        for (let i = 0; i < positions.length; i += 3) {
            positions[i + 2] += this.speed * 0.5;
            
            if (positions[i + 2] > 100) {
                positions[i + 2] = -100;
                positions[i] = (Math.random() - 0.5) * 200;
                positions[i + 1] = (Math.random() - 0.5) * 200;
            }
        }
        this.starField.geometry.attributes.position.needsUpdate = true;
    }
    
    setupUI() {
        const startButton = document.getElementById('startButton');
        const restartButton = document.getElementById('restartButton');
        
        startButton.addEventListener('click', async () => {
            await this.controls.requestPermission();
            this.startGame();
        });
        
        restartButton.addEventListener('click', () => {
            this.restartGame();
        });
    }
    
    async startGame() {
        document.getElementById('startScreen').style.display = 'none';
        this.gameState = 'playing';
        this.speed = this.baseSpeed;
        this.score = 0;
    }
    
    gameOver() {
        this.gameState = 'gameOver';
        document.getElementById('finalScore').textContent = Math.floor(this.score);
        document.getElementById('gameOver').style.display = 'flex';
    }
    
    restartGame() {
        // Reset game state
        this.gameState = 'start';
        this.speed = 0;
        this.score = 0;
        this.worldZ = 0;
        this.activeChunks.forEach(obsArr => obsArr.forEach(o => this.scene.remove(o)));
        this.activeChunks.clear();
        
        // Reset spaceship position
        this.spaceship.position.set(0, 0, 0);
        this.spaceship.rotation.set(Math.PI/2, 0, 0);
        this.camera.position.set(0, 2, 5);
        
        // Clear obstacles
        this.obstacles.forEach(obstacle => this.scene.remove(obstacle));
        this.obstacles = [];
        
        // Hide game over screen
        document.getElementById('gameOver').style.display = 'none';
        document.getElementById('startScreen').style.display = 'flex';
    }
    
    updateUI() {
        document.getElementById('speedValue').textContent = Math.floor(this.speed * 100);
        document.getElementById('scoreValue').textContent = Math.floor(this.score);
    }
    
    updateCamera() {
        if (this.cameraMode === 'third') {
            this.camera.position.x += (this.spaceship.position.x - this.camera.position.x) * 0.1;
            this.camera.position.y += (this.spaceship.position.y + 2 - this.camera.position.y) * 0.1;
            this.camera.position.z += (5 - this.camera.position.z) * 0.1;
            this.camera.lookAt(this.spaceship.position.x, this.spaceship.position.y, this.spaceship.position.z - 5);
        } else {
            const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.spaceship.quaternion);
            const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.spaceship.quaternion);
            const cockpitPos = new THREE.Vector3().copy(this.spaceship.position)
                .add(forward.clone().multiplyScalar(0.5))
                .add(up.clone().multiplyScalar(0.1));
            this.camera.position.lerp(cockpitPos, 0.5);
            const lookTarget = new THREE.Vector3().copy(this.spaceship.position).add(forward.clone().multiplyScalar(10));
            this.camera.lookAt(lookTarget);
        }
    }
    
    toggleCamera() {
        this.cameraMode = this.cameraMode === 'third' ? 'cockpit' : 'third';
    }
    
    handleResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        this.updateSpaceship();
        this.updateObstacles();
        this.updateStarField();
        this.updateUI();
        this.updateCamera();
        
        this.renderer.render(this.scene, this.camera);
    }
    
    generateChunk(index) {
        const zStart = -(index + 1) * this.chunkLength;
        const zEnd = -index * this.chunkLength;
        const density = 12 + Math.floor(this.speed * 20);
        const created = [];
        
        for (let i = 0; i < density; i++) {
            const obs = this.createObstacle();
            obs.position.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, zStart + Math.random() * (zEnd - zStart));
            this.scene.add(obs);
            this.obstacles.push(obs);
            created.push(obs);
        }
        
        this.activeChunks.set(index, created);
    }
    
    cleanupChunks(minKeepIndex) {
        for (const [idx, arr] of this.activeChunks.entries()) {
            if (idx < minKeepIndex) {
                arr.forEach(o => this.scene.remove(o));
                this.activeChunks.delete(idx);
            }
        }
    }
}

// Start the game when page loads
new SpaceFlightGame();