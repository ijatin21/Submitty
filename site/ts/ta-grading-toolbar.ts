import { closeAllComponents, getFirstOpenComponentId, getGradeableId, NO_COMPONENT_ID } from './ta-grading-rubric';

function waitForAllAjaxToComplete(callback: { (): void }) {
    const checkAjax = () => {
        if ($.active > 0) {
            setTimeout(checkAjax, 100);
        }
        else {
            callback();
        }
    };
    checkAjax();
}

async function flushPendingAnnotationSave(): Promise<boolean> {
    if (typeof window.flushAnnotationSave !== 'function') {
        return true;
    }
    // Loop in case the grader makes another edit while waiting for the previous save.
    while (true) {
        const saved = await window.flushAnnotationSave();
        if (!saved) {
            return false;
        }
        if (typeof window.hasPendingAnnotationSave !== 'function' || !window.hasPendingAnnotationSave()) {
            return true;
        }
    }
}

function getAnnotationConfirmMessage(annotationConfirmMessage: string, clearConfirmMessage: string): string {
    if (typeof window.hasUnsavedAnnotationClear === 'function' && window.hasUnsavedAnnotationClear()) {
        return clearConfirmMessage;
    }
    return annotationConfirmMessage;
}

function navigateAfterSaving(
    windowLocation: string,
    componentConfirmMessage: string,
    annotationConfirmMessage: string,
    clearConfirmMessage: string,
) {
    if (getGradeableId() !== '') {
        closeAllComponents(true)
            .then(() => flushPendingAnnotationSave())
            .then((annotationsSaved) => {
                if (!annotationsSaved && !confirm(getAnnotationConfirmMessage(annotationConfirmMessage, clearConfirmMessage))) {
                    return;
                }
                waitForAllAjaxToComplete(() => {
                    window.location.href = windowLocation;
                });
            })
            .catch(() => flushPendingAnnotationSave().then((annotationsSaved) => {
                if (!annotationsSaved && !confirm(getAnnotationConfirmMessage(annotationConfirmMessage, clearConfirmMessage))) {
                    return;
                }
                if (confirm(componentConfirmMessage)) {
                    window.location.href = windowLocation;
                }
            }));
    }
    else {
        window.location.href = windowLocation;
    }
}

export function gotoMainPage() {
    const window_location = $('#main-page')[0].dataset.href!;

    navigateAfterSaving(
        window_location,
        'Could not save open component, go to main page anyway?',
        'Could not save image annotations, go to main page anyway?',
        'Cleared image annotations have not been saved, go to main page anyway?',
    );
};

export function gotoPrevStudent() {
    let filter;
    const navigate_assigned_students_only
        = localStorage.getItem(
            'general-setting-navigate-assigned-students-only',
        ) !== 'false';

    const inquiry_status = window.Cookies.get('inquiry_status');
    if (inquiry_status === 'on') {
        filter = 'active-inquiry';
    }
    else {
        if (
            localStorage.getItem('general-setting-arrow-function')
            !== 'active-inquiry'
        ) {
            filter
                = localStorage.getItem('general-setting-arrow-function')
                    || 'default';
        }
        else {
            filter = 'default';
        }
    }
    const selector = '#prev-student';
    let window_location = `${$(selector)[0].dataset.href}&filter=${filter}`;

    switch (filter) {
        case 'ungraded':
            window_location += `&component_id=${getFirstOpenComponentId()}`;
            break;
        case 'itempool':
            window_location += `&component_id=${getFirstOpenComponentId(true)}`;
            break;
        case 'ungraded-itempool':
            // TODO: ???
            // eslint-disable-next-line no-var
            var component_id = getFirstOpenComponentId(true);
            if (component_id === NO_COMPONENT_ID) {
                // eslint-disable-next-line no-useless-assignment
                component_id = getFirstOpenComponentId();
            }
            break;
        case 'inquiry':
            window_location += `&component_id=${getFirstOpenComponentId()}`;
            break;
        case 'active-inquiry':
            window_location += `&component_id=${getFirstOpenComponentId()}`;
            break;
    }

    if (!navigate_assigned_students_only) {
        window_location += '&navigate_assigned_students_only=false';
    }

    navigateAfterSaving(
        window_location,
        'Could not save open component, change student anyway?',
        'Could not save image annotations, change student anyway?',
        'Cleared image annotations have not been saved, change student anyway?',
    );
};

export function gotoNextStudent() {
    let filter;
    const navigate_assigned_students_only
        = localStorage.getItem(
            'general-setting-navigate-assigned-students-only',
        ) !== 'false';

    const inquiry_status = window.Cookies.get('inquiry_status');
    if (inquiry_status === 'on') {
        filter = 'active-inquiry';
    }
    else {
        if (
            localStorage.getItem('general-setting-arrow-function')
            !== 'active-inquiry'
        ) {
            filter
                = localStorage.getItem('general-setting-arrow-function')
                    || 'default';
        }
        else {
            filter = 'default';
        }
    }
    const selector = '#next-student';
    let window_location = `${$(selector)[0].dataset.href}&filter=${filter}`;

    switch (filter) {
        case 'ungraded':
            window_location += `&component_id=${getFirstOpenComponentId()}`;
            break;
        case 'itempool':
            window_location += `&component_id=${getFirstOpenComponentId(true)}`;
            break;
        case 'ungraded-itempool':
            // TODO: ???
            // eslint-disable-next-line no-var
            var component_id = getFirstOpenComponentId(true);
            if (component_id === NO_COMPONENT_ID) {
                // eslint-disable-next-line no-useless-assignment
                component_id = getFirstOpenComponentId();
            }
            break;
        case 'inquiry':
            window_location += `&component_id=${getFirstOpenComponentId()}`;
            break;
        case 'active-inquiry':
            window_location += `&component_id=${getFirstOpenComponentId()}`;
            break;
    }

    if (!navigate_assigned_students_only) {
        window_location += '&navigate_assigned_students_only=false';
    }

    navigateAfterSaving(
        window_location,
        'Could not save open component, change student anyway?',
        'Could not save image annotations, change student anyway?',
        'Cleared image annotations have not been saved, change student anyway?',
    );
}
