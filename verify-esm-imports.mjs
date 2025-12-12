#!/usr/bin/env node

// Test ESM imports to verify the fix
console.log('Testing ESM imports...');

try {
    // Test importing reka-ui as ESM
    console.log('1. Testing reka-ui import...');
    const rekaUiPath = './node_modules/reka-ui/dist/index.js';
    const rekaUi = await import(rekaUiPath);
    console.log('✅ reka-ui imported successfully');
    
    // Test importing lucide-vue-next as ESM
    console.log('2. Testing lucide-vue-next import...');
    const lucidePath = './node_modules/lucide-vue-next/dist/esm/lucide-vue-next.js';
    const lucide = await import(lucidePath);
    console.log('✅ lucide-vue-next imported successfully');
    
    // Test importing class-variance-authority as ESM
    console.log('3. Testing class-variance-authority import...');
    const cvaPath = './node_modules/class-variance-authority/dist/index.mjs';
    const cva = await import(cvaPath);
    console.log('✅ class-variance-authority imported successfully');
    
    console.log('\n🎉 All ESM imports successful! The ReferenceError should be resolved.');
    console.log('\nThe form components should now be responsive to clicks.');
    
} catch (error) {
    console.error('❌ Error during ESM import test:', error);
    console.error('\nThis suggests the ReferenceError might still occur.');
    console.error('Error details:', error.message);
    process.exit(1);
}