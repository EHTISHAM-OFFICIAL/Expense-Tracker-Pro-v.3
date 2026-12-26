// app-scanner.js — Receipt scanner, camera, OCR (Tesseract.js)

EnhancedExpenseTracker.prototype.openReceiptScanner = function() {
    const modal = document.getElementById('receiptScannerModal');
    if (modal) modal.classList.add('active');
    this.currentReceiptImage = null;
    this.currentOCRData = null;
    
    const cameraPreview = document.getElementById('cameraPreview');
    if (cameraPreview) cameraPreview.style.display = 'none';
    const receiptPreview = document.getElementById('receiptPreview');
    if (receiptPreview) receiptPreview.style.display = 'none';
    const ocrResults = document.getElementById('ocrResults');
    if (ocrResults) ocrResults.style.display = 'none';
    const processReceiptBtn = document.getElementById('processReceiptBtn');
    if (processReceiptBtn) processReceiptBtn.style.display = 'none';
    const useExtractedDataBtn = document.getElementById('useExtractedDataBtn');
    if (useExtractedDataBtn) useExtractedDataBtn.style.display = 'none';
    const receiptUpload = document.getElementById('receiptUpload');
    if (receiptUpload) receiptUpload.value = '';
    
    this.stopCamera();
};

EnhancedExpenseTracker.prototype.closeReceiptScanner = function() {
    this.stopCamera();
    const modal = document.getElementById('receiptScannerModal');
    if (modal) modal.classList.remove('active');
    this.currentReceiptImage = null;
    this.currentOCRData = null;
};

EnhancedExpenseTracker.prototype.startCamera = async function() {
    try {
        const constraints = {
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        };
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        // Closed while the permission prompt was open: release the camera
        if (!document.getElementById('receiptScannerModal')?.classList.contains('active')) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }
        this.stopCamera();
        this.cameraStream = stream;
        const video = document.getElementById('cameraVideo');
        if (video) video.srcObject = this.cameraStream;
        const cameraPreview = document.getElementById('cameraPreview');
        if (cameraPreview) cameraPreview.style.display = 'block';
        
    } catch (error) {
        console.error('Error accessing camera:', error);
        alert('Could not access camera. Please upload an image instead.');
    }
};

EnhancedExpenseTracker.prototype.stopCamera = function() {
    if (this.cameraStream) {
        this.cameraStream.getTracks().forEach(track => track.stop());
        this.cameraStream = null;
    }
};

EnhancedExpenseTracker.prototype.captureReceipt = function() {
    const video = document.getElementById('cameraVideo');
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    this.currentReceiptImage = this.shrinkImage(canvas, canvas.width, canvas.height);
    const receiptPreview = document.getElementById('receiptPreview');
    if (receiptPreview) {
        receiptPreview.src = this.currentReceiptImage;
        receiptPreview.style.display = 'block';
    }
    
    const processReceiptBtn = document.getElementById('processReceiptBtn');
    if (processReceiptBtn) processReceiptBtn.style.display = 'block';
    
    this.stopCamera();
    const cameraPreview = document.getElementById('cameraPreview');
    if (cameraPreview) cameraPreview.style.display = 'none';
};

EnhancedExpenseTracker.prototype.handleReceiptUpload = function(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        const image = new Image();
        image.onload = () => {
            this.currentReceiptImage = this.shrinkImage(image, image.width, image.height);
            const receiptPreview = document.getElementById('receiptPreview');
            if (receiptPreview) {
                receiptPreview.src = this.currentReceiptImage;
                receiptPreview.style.display = 'block';
            }
            const processReceiptBtn = document.getElementById('processReceiptBtn');
            if (processReceiptBtn) processReceiptBtn.style.display = 'block';
        };
        image.src = e.target.result;
    };
    reader.readAsDataURL(file);
};

EnhancedExpenseTracker.prototype.processReceiptOCR = async function() {
    if (!this.currentReceiptImage) {
        alert('Please capture or upload a receipt image first.');
        return;
    }
    
    const processBtn = document.getElementById('processReceiptBtn');
    if (!processBtn) return;
    
    const originalText = processBtn.innerHTML;
    processBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
    processBtn.disabled = true;
    
    try {
        const worker = await Tesseract.createWorker();
        await worker.loadLanguage('eng');
        await worker.initialize('eng');
        
        const { data: { text, confidence } } = await worker.recognize(this.currentReceiptImage);
        await worker.terminate();
        
        this.currentOCRData = this.parseReceiptText(text, confidence);
        
        const ocrContainer = document.getElementById('ocrData');
        if (ocrContainer) ocrContainer.innerHTML = '';
        
        if (this.currentOCRData.merchant && ocrContainer) {
            ocrContainer.innerHTML += `
                <div class="ocr-item">
                    <span>Merchant:</span>
                    <span style="font-weight: 600;">${this.escapeHtml(this.currentOCRData.merchant)}</span>
                </div>
            `;
        }
        
        if (this.currentOCRData.amount && ocrContainer) {
            ocrContainer.innerHTML += `
                <div class="ocr-item">
                    <span>Amount:</span>
                    <span style="font-weight: 600;">${this.formatAmount(this.currentOCRData.amount)}</span>
                </div>
            `;
        }
        
        if (this.currentOCRData.date && ocrContainer) {
            ocrContainer.innerHTML += `
                <div class="ocr-item">
                    <span>Date:</span>
                    <span>${this.currentOCRData.date}</span>
                </div>
            `;
        }
        
        if (ocrContainer) {
            ocrContainer.innerHTML += `
                <div class="ocr-item">
                    <span>Confidence:</span>
                    <span>${confidence.toFixed(1)}%</span>
                </div>
            `;
            ocrContainer.innerHTML += `
                <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid var(--border-color);">
                    <div style="font-weight: 600; margin-bottom: 8px;">Extracted Text:</div>
                    <div style="font-size: 11px; color: var(--text-secondary); max-height: 100px; overflow-y: auto;">
                        ${this.escapeHtml(text.substring(0, 500))}${text.length > 500 ? '...' : ''}
                    </div>
                </div>
            `;
        }
        
        const ocrResults = document.getElementById('ocrResults');
        if (ocrResults) ocrResults.style.display = 'block';
        const useExtractedDataBtn = document.getElementById('useExtractedDataBtn');
        if (useExtractedDataBtn) useExtractedDataBtn.style.display = 'block';
        
    } catch (error) {
        console.error('OCR Error:', error);
        alert('Error processing receipt. Please try again or enter manually.');
    } finally {
        processBtn.innerHTML = originalText;
        processBtn.disabled = false;
    }
};

EnhancedExpenseTracker.prototype.parseReceiptText = function(text, confidence) {
    const result = {
        merchant: '',
        amount: 0,
        date: localDate(),
        confidence: confidence
    };
    
    const lines = text.split('\n');
    if (lines.length > 0) {
        result.merchant = lines[0].substring(0, 50);
    }
    
    const amountRegex = /(\d+\.\d{2})/g;
    const amounts = text.match(amountRegex);
    if (amounts && amounts.length > 0) {
        result.amount = parseFloat(amounts[amounts.length - 1]);
    }
    
    const dateRegex = /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})|(\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})/g;
    const dates = text.match(dateRegex);
    if (dates && dates.length > 0) {
        try {
            result.date = localDate(new Date(dates[0]));
        } catch (e) {}
    }
    
    return result;
};

EnhancedExpenseTracker.prototype.useExtractedData = function() {
    if (!this.currentOCRData) {
        alert('No data extracted yet.');
        return;
    }
    
    const data = this.currentOCRData;
    const image = this.currentReceiptImage;
    this.closeReceiptScanner();
    this.openAddModal();
    // Keep the receipt attached to the new expense
    this.currentOCRData = data;
    this.currentReceiptImage = image;
    
    setTimeout(() => {
        if (data.merchant) {
            const descriptionInput = document.getElementById('description');
            if (descriptionInput) descriptionInput.value = data.merchant;
        }
        if (data.amount > 0) {
            const amountInput = document.getElementById('amount');
            if (amountInput) amountInput.value = data.amount.toFixed(2);
        }
        if (data.date) {
            const dateInput = document.getElementById('date');
            if (dateInput) dateInput.value = data.date;
        }
    }, 100);
};

EnhancedExpenseTracker.prototype.shrinkImage = function(source, width, height) {
    const scale = Math.min(1, 1000 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.6);
};
