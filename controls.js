export class Controls {
    constructor() {
        this.gyroSupported = false;
        this.permissionGranted = false;
        
        this.rotation = { x: 0, y: 0, z: 0 };
        this.touch = { x: 0, y: 0, active: false };
        this.thrust = 0;
        this.yaw = 0;
        
        this.touchStartPos = { x: 0, y: 0 };
        this.smoothing = 0.1;
        
        this.init();
    }
    
    async init() {
        // Check for gyroscope support
        if ('DeviceOrientationEvent' in window) {
            this.gyroSupported = true;
            
            // Request permission for iOS 13+
            if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                try {
                    const permission = await DeviceOrientationEvent.requestPermission();
                    this.permissionGranted = permission === 'granted';
                } catch (error) {
                    console.log('Permission request failed:', error);
                }
            } else {
                this.permissionGranted = true;
            }
        }
        
        if (this.gyroSupported && this.permissionGranted) {
            this.setupGyroControls();
        }
        
        this.setupTouchControls();
    }
    
    setupGyroControls() {
        window.addEventListener('deviceorientation', (event) => {
            if (event.alpha !== null && event.beta !== null && event.gamma !== null) {
                // Convert degrees to radians and apply smoothing
                const targetX = (event.beta - 90) * Math.PI / 180; // Pitch
                const targetZ = -(event.gamma) * Math.PI / 180; // Roll (inverted)
                
                this.rotation.x += (targetX - this.rotation.x) * this.smoothing;
                this.rotation.z += (targetZ - this.rotation.z) * this.smoothing;
                
                // Clamp rotation to prevent over-rotation
                this.rotation.x = Math.max(-Math.PI/3, Math.min(Math.PI/3, this.rotation.x));
                this.rotation.z = Math.max(-Math.PI/4, Math.min(Math.PI/4, this.rotation.z));
            }
        });
    }
    
    setupTouchControls() {
        const canvas = document.getElementById('gameCanvas');
        
        canvas.addEventListener('touchstart', (event) => {
            event.preventDefault();
            const touch = event.touches[0];
            this.touchStartPos.x = touch.clientX;
            this.touchStartPos.y = touch.clientY;
            this.touch.active = true;
        });
        
        canvas.addEventListener('touchmove', (event) => {
            event.preventDefault();
            if (!this.touch.active) return;
            
            const touch = event.touches[0];
            const deltaX = touch.clientX - this.touchStartPos.x;
            const deltaY = touch.clientY - this.touchStartPos.y;
            
            // Normalize to screen size
            const screenWidth = window.innerWidth;
            const screenHeight = window.innerHeight;
            
            // Yaw control (left/right swipe)
            this.yaw = -(deltaX / screenWidth) * 2;
            this.yaw = Math.max(-1, Math.min(1, this.yaw));
            
            // Thrust control (up/down swipe)
            this.thrust = -(deltaY / screenHeight) * 2;
            this.thrust = Math.max(-1, Math.min(1, this.thrust));
        });
        
        canvas.addEventListener('touchend', (event) => {
            event.preventDefault();
            this.touch.active = false;
            // Smoothly return to neutral
            this.yaw *= 0.9;
            this.thrust *= 0.9;
        });
    }
    
    async requestPermission() {
        if (this.gyroSupported && !this.permissionGranted) {
            if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                try {
                    const permission = await DeviceOrientationEvent.requestPermission();
                    this.permissionGranted = permission === 'granted';
                    if (this.permissionGranted) {
                        this.setupGyroControls();
                    }
                } catch (error) {
                    console.log('Permission request failed:', error);
                }
            }
        }
        return this.permissionGranted;
    }
    
    getRotation() {
        return this.rotation;
    }
    
    getYaw() {
        return this.yaw;
    }
    
    getThrust() {
        return this.thrust;
    }
    
    update() {
        // Apply decay to touch controls when not actively touching
        if (!this.touch.active) {
            this.yaw *= 0.95;
            this.thrust *= 0.95;
        }
    }
}