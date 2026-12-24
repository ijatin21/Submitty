import '../../ts/ImageAnnotationEmbedded';

const initialState = { width: 200, height: 100, markers: [] };
const oneMarkerState = {
    width: 200,
    height: 100,
    markers: [{ typeName: 'FreehandMarker', id: 'm1' }],
};
const twoMarkerState = {
    width: 200,
    height: 100,
    markers: [
        { typeName: 'FreehandMarker', id: 'm1' },
        { typeName: 'ArrowMarker', id: 'm2' },
    ],
};

class MockMarkerArea extends HTMLElement {
    constructor() {
        super();
        this.state = { width: 200, height: 100, markers: [] };
        this.undoStack = [];
        this.editors = [];
        this.selectedMarkerEditors = [];
    }

    connectedCallback() {
        this.dispatchEvent(new CustomEvent('areashow', { detail: { markerArea: this } }));
    }

    getState() {
        return JSON.parse(JSON.stringify(this.state));
    }

    restoreState(state, addUndoStep = true) {
        this.state = JSON.parse(JSON.stringify(state));
        this.editors = (this.state.markers || []).map((marker) => ({ marker }));
        this.selectedMarkerEditors = [];
        if (addUndoStep) {
            this.undoStack.push(JSON.parse(JSON.stringify(this.state)));
            this.dispatchEvent(new CustomEvent('areastatechange', { detail: { markerArea: this } }));
        }
        this.dispatchEvent(new CustomEvent('arearestorestate', { detail: { markerArea: this } }));
    }

    undo() {
        if (this.undoStack.length > 0) {
            const previousState = this.undoStack.pop();
            this.restoreState(previousState, false);
        }
    }
}

class MockAnnotationEditor extends HTMLElement {
    constructor() {
        super();
        this.markerArea = new MockMarkerArea();
        this.targetImage = null;
        this.settings = {
            renderOnSave: false,
            rendererSettings: {},
            autoZoomIn: false,
            autoZoomOut: false,
        };
    }

    connectedCallback() {
        this.appendChild(this.markerArea);
    }

    restoreState(state) {
        this.markerArea.restoreState(state);
    }
}

class MockMarkerView extends HTMLElement {
    show() {}
}

class MockRenderer {
    rasterize() {
        return Promise.resolve('data:image/png;base64,annotated');
    }
}

if (!customElements.get('mock-marker-area')) {
    customElements.define('mock-marker-area', MockMarkerArea);
}
if (!customElements.get('mock-annotation-editor')) {
    customElements.define('mock-annotation-editor', MockAnnotationEditor);
}
if (!customElements.get('mock-marker-view')) {
    customElements.define('mock-marker-view', MockMarkerView);
}

function prepareImageViewer() {
    document.body.replaceChildren();
    const viewer = document.createElement('div');
    viewer.id = 'image-viewer';
    const image = document.createElement('img');
    image.id = 'annotatable-image';
    Object.defineProperties(image, {
        complete: { configurable: true, value: true },
        naturalWidth: { configurable: true, value: 200 },
        naturalHeight: { configurable: true, value: 100 },
    });
    viewer.appendChild(image);
    document.body.appendChild(viewer);
    const status = document.createElement('div');
    status.id = 'annotation-status';
    document.body.appendChild(status);
}

async function flushMicrotasks() {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

async function flushReady() {
    await new Promise((resolve) => $(() => setTimeout(resolve, 0)));
    await flushMicrotasks();
}

beforeEach(async () => {
    window.cleanupAnnotationEditor();
    prepareImageViewer();
    Object.defineProperty(window, 'markerjs3', {
        configurable: true,
        value: {
            MarkerArea: MockMarkerArea,
            MarkerView: MockMarkerView,
            Renderer: MockRenderer,
        },
    });
    Object.defineProperty(window, 'markerjsUI', {
        configurable: true,
        value: {
            AnnotationEditor: MockAnnotationEditor,
        },
    });
    window.initImageAnnotation('g1', 'u1', 'grader1', 'exam.png', 'exam.png', 'token', false, {
        grader1: JSON.stringify(initialState),
    });
    await flushReady();
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    window.cleanupAnnotationEditor();
    delete window.markerjs3;
    delete window.markerjsUI;
});

test('opens a docked AnnotationEditor inside #image-viewer with visible status and auto-zoom', () => {
    window.addAnnotations();

    const editor = document.getElementById('global-annotation-editor');
    expect(editor).toBeInstanceOf(MockAnnotationEditor);
    expect(document.getElementById('global-annotation-editor-wrapper').parentElement.id).toBe('image-viewer');
    expect(document.getElementById('annotation-editor-status')).not.toBeNull();
    expect(editor.settings.autoZoomIn).toBe(true);
    expect(editor.settings.autoZoomOut).toBe(true);
});

test('automatically saves changes after debounce and also saves when Undo restores an earlier state', async () => {
    jest.useFakeTimers();
    const ajax = jest.spyOn($, 'ajax').mockImplementation((options) => {
        options.success({ status: 'success' });
        return {};
    });

    window.addAnnotations();
    const editor = document.getElementById('global-annotation-editor');
    jest.advanceTimersByTime(1000);
    expect(ajax).not.toHaveBeenCalled();

    editor.markerArea.undoStack.push(initialState);
    editor.markerArea.state = oneMarkerState;
    editor.markerArea.dispatchEvent(new Event('areastatechange'));
    jest.advanceTimersByTime(600);
    await flushMicrotasks();

    expect(ajax).toHaveBeenCalledTimes(1);
    expect(JSON.parse(ajax.mock.calls[0][0].data.annotations)).toEqual(oneMarkerState);

    editor.markerArea.undo();
    jest.advanceTimersByTime(600);
    await flushMicrotasks();

    expect(ajax).toHaveBeenCalledTimes(2);
    expect(JSON.parse(ajax.mock.calls[1][0].data.annotations)).toEqual(initialState);
});

test('does not autosave an empty Undo baseline over saved markers', async () => {
    jest.useFakeTimers();
    const ajax = jest.spyOn($, 'ajax').mockImplementation((options) => {
        options.success({ status: 'success' });
        return {};
    });

    prepareImageViewer();
    window.initImageAnnotation('g1', 'u1', 'grader1', 'exam.png', 'exam.png', 'token', false, {
        grader1: JSON.stringify(oneMarkerState),
    });
    jest.advanceTimersByTime(0);
    await flushMicrotasks();

    window.addAnnotations();
    const editor = document.getElementById('global-annotation-editor');
    editor.markerArea.undoStack.push(initialState);
    editor.markerArea.undo();
    jest.advanceTimersByTime(1000);
    await flushMicrotasks();

    expect(ajax).not.toHaveBeenCalled();
    expect(document.getElementById('annotation-editor-status').textContent).toContain('not auto-saved');
});

test('serializes overlapping saves so older snapshots cannot overwrite newer ones', async () => {
    jest.useFakeTimers();
    const calls = [];
    jest.spyOn($, 'ajax').mockImplementation((options) => {
        calls.push(options);
        return {};
    });

    window.addAnnotations();
    const editor = document.getElementById('global-annotation-editor');
    editor.markerArea.state = oneMarkerState;
    editor.markerArea.dispatchEvent(new Event('areastatechange'));
    jest.advanceTimersByTime(600);
    await flushMicrotasks();

    editor.markerArea.state = twoMarkerState;
    editor.markerArea.dispatchEvent(new Event('areastatechange'));
    jest.advanceTimersByTime(600);
    await flushMicrotasks();

    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0].data.annotations)).toEqual(oneMarkerState);

    calls[0].success({ status: 'success' });
    await flushMicrotasks();

    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[1].data.annotations)).toEqual(twoMarkerState);
    calls[1].success({ status: 'success' });
    await flushMicrotasks();
});

test('ignores stale save completions after switching to another image', async () => {
    let firstSaveOptions;
    jest.spyOn($, 'ajax').mockImplementation((options) => {
        firstSaveOptions = options;
        return {};
    });

    window.addAnnotations();
    const editorA = document.getElementById('global-annotation-editor');
    editorA.markerArea.state = oneMarkerState;
    editorA.markerArea.dispatchEvent(new Event('areastatechange'));
    const savePromise = window.saveAnnotations();
    await flushMicrotasks();

    prepareImageViewer();
    window.initImageAnnotation('g1', 'u2', 'grader1', 'student-b.png', 'student-b.png', 'token', false, {
        grader1: JSON.stringify(twoMarkerState),
    });
    await flushReady();
    window.addAnnotations();
    const editorB = document.getElementById('global-annotation-editor');

    firstSaveOptions.success({ status: 'success' });
    await savePromise;
    await flushMicrotasks();

    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Discard').click();
    await flushMicrotasks();
    expect(editorB.markerArea.getState()).toEqual(twoMarkerState);
});

test('keeps unresolved save failures separate from queue continuity', async () => {
    let callCount = 0;
    let firstSave;
    jest.spyOn($, 'ajax').mockImplementation((options) => {
        callCount += 1;
        if (callCount === 1) {
            firstSave = options;
        }
        else {
            options.success({ status: 'success' });
        }
        return {};
    });

    window.addAnnotations();
    const editorA = document.getElementById('global-annotation-editor');
    editorA.markerArea.state = oneMarkerState;
    editorA.markerArea.dispatchEvent(new Event('areastatechange'));
    const firstPromise = window.saveAnnotations();
    await flushMicrotasks();

    prepareImageViewer();
    window.initImageAnnotation('g1', 'u2', 'grader1', 'student-b.png', 'student-b.png', 'token', false, {
        grader1: JSON.stringify(initialState),
    });
    await flushReady();

    firstSave.error({}, 'error', 'Server down');
    await firstPromise;
    expect(await window.flushAnnotationSave()).toBe(false);

    // Saving image B succeeds but must not clear image A's unresolved failure.
    window.addAnnotations();
    const editorB = document.getElementById('global-annotation-editor');
    editorB.markerArea.state = twoMarkerState;
    editorB.markerArea.dispatchEvent(new Event('areastatechange'));
    expect(await window.saveAnnotations()).toBe(true);
    expect(await window.flushAnnotationSave()).toBe(false);
});

test('keeps Done open when a newer edit arrives during the save POST', async () => {
    let pendingSave;
    jest.spyOn($, 'ajax').mockImplementation((options) => {
        pendingSave = options;
        return {};
    });

    window.addAnnotations();
    const editor = document.getElementById('global-annotation-editor');
    editor.markerArea.state = oneMarkerState;
    editor.markerArea.dispatchEvent(new Event('areastatechange'));
    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Done').click();
    await flushMicrotasks();

    // Edit made while Done's save is still in flight.
    editor.markerArea.state = twoMarkerState;
    editor.markerArea.dispatchEvent(new Event('areastatechange'));

    pendingSave.success({ status: 'success' });
    await flushMicrotasks();

    expect(document.getElementById('global-annotation-editor-wrapper').style.display).toBe('flex');
});

test('clear with an open editor cancels autosave and reports unsaved clear on flush', async () => {
    jest.useFakeTimers();
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    const ajax = jest.spyOn($, 'ajax').mockImplementation((options) => {
        options.success({ status: 'success' });
        return {};
    });

    prepareImageViewer();
    window.initImageAnnotation('g1', 'u1', 'grader1', 'exam.png', 'exam.png', 'token', false, {
        grader1: JSON.stringify(oneMarkerState),
    });
    jest.advanceTimersByTime(0);
    await flushMicrotasks();

    window.addAnnotations();
    const editor = document.getElementById('global-annotation-editor');
    editor.markerArea.state = twoMarkerState;
    editor.markerArea.dispatchEvent(new Event('areastatechange'));

    window.clearAnnotations();
    jest.advanceTimersByTime(1000);
    await flushMicrotasks();

    expect(ajax).not.toHaveBeenCalled();
    expect(document.getElementById('annotation-status').textContent).toBe('Annotations cleared (not saved)');
    expect(window.hasUnsavedAnnotationClear()).toBe(true);
    expect(await window.flushAnnotationSave()).toBe(false);
});

test('discard waits for an in-flight save before restoring the baseline', async () => {
    let pendingSave;
    jest.spyOn($, 'ajax').mockImplementation((options) => {
        pendingSave = options;
        return {};
    });

    prepareImageViewer();
    window.initImageAnnotation('g1', 'u1', 'grader1', 'exam.png', 'exam.png', 'token', false, {
        grader1: JSON.stringify(oneMarkerState),
    });
    await flushReady();

    window.addAnnotations();
    const editor = document.getElementById('global-annotation-editor');
    editor.markerArea.state = twoMarkerState;
    editor.markerArea.dispatchEvent(new Event('areastatechange'));
    void window.saveAnnotations();
    await flushMicrotasks();

    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Discard').click();
    await flushMicrotasks();
    expect(document.getElementById('global-annotation-editor-wrapper').style.display).toBe('flex');

    pendingSave.success({ status: 'success' });
    await flushMicrotasks();

    expect(editor.markerArea.getState()).toEqual(twoMarkerState);
    expect(document.getElementById('global-annotation-editor-wrapper').style.display).toBe('none');
});
