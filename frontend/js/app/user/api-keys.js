const Mn       = require('backbone.marionette');
const App      = require('../main');
const template = require('./api-keys.ejs');

require('jquery-serializejson');

module.exports = Mn.View.extend({
    template:  template,
    className: 'modal-dialog modal-lg',

    ui: {
        form:         'form',
        buttons:      '.modal-footer button',
        cancel:       'button.cancel',
        create:       'button.create',
        list:         '#api-keys-list',
        createForm:   '#create-api-key-form',
        keyName:      'input[name="name"]',
        newKeyModal:  '#new-key-modal',
        newKeyValue:  '#new-key-value',
        copyKey:      'button.copy-key',
        generalError: '#error-info',
    },

    events: {
        'click @ui.create': function (e) {
            e.preventDefault();
            this.ui.generalError.hide();
            let form = this.ui.form.serializeJSON();

            if (!form.name || form.name.trim() === '') {
                this.ui.generalError.text('Name is required').show();
                return;
            }

            let data = {
                name: form.name.trim()
            };

            this.ui.buttons.prop('disabled', true).addClass('btn-disabled');
            App.Api.Users.createApiKey(this.model.get('id'), data)
                .then(result => {
                    // Store the new key and update the list without re-rendering
                    this.apiKeys.push(result);

                    // Show the new key (only time it will be visible)
                    this.ui.newKeyValue.val(result.key);
                    this.ui.newKeyModal.show();
                    this.ui.keyName.val('');

                    // Update the list in the DOM without full re-render
                    this.updateKeyList();

                    this.ui.buttons.prop('disabled', false).removeClass('btn-disabled');
                })
                .catch(err => {
                    this.ui.generalError.text(err.message).show();
                    this.ui.buttons.prop('disabled', false).removeClass('btn-disabled');
                });
        },

        'click @ui.copyKey': function (e) {
            e.preventDefault();
            let input = this.ui.newKeyValue[0];
            input.select();
            input.setSelectionRange(0, 99999); // For mobile devices

            try {
                // Try modern clipboard API first
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(input.value)
                        .then(() => {
                            this.ui.copyKey.html('<i class="fe fe-check"></i> Copied!');
                            setTimeout(() => {
                                this.ui.copyKey.html('<i class="fe fe-copy"></i> Copy');
                            }, 2000);
                        })
                        .catch(() => {
                            // Fallback to execCommand
                            document.execCommand('copy');
                            this.ui.copyKey.html('<i class="fe fe-check"></i> Copied!');
                            setTimeout(() => {
                                this.ui.copyKey.html('<i class="fe fe-copy"></i> Copy');
                            }, 2000);
                        });
                } else {
                    // Fallback for older browsers
                    document.execCommand('copy');
                    this.ui.copyKey.html('<i class="fe fe-check"></i> Copied!');
                    setTimeout(() => {
                        this.ui.copyKey.html('<i class="fe fe-copy"></i> Copy');
                    }, 2000);
                }
            } catch (err) {
                this.ui.copyKey.html('<i class="fe fe-x"></i> Failed');
                setTimeout(() => {
                    this.ui.copyKey.html('<i class="fe fe-copy"></i> Copy');
                }, 2000);
            }
        },

        'click .close-key-modal': function (e) {
            e.preventDefault();
            this.ui.newKeyModal.hide();
            this.ui.newKeyValue.val('');
        },

        'click .delete-key': function (e) {
            e.preventDefault();
            let keyId = parseInt($(e.currentTarget).data('key-id'), 10);
            let keyName = $(e.currentTarget).data('key-name');

            if (confirm('Are you sure you want to delete the API key "' + keyName + '"?')) {
                App.Api.Users.deleteApiKey(this.model.get('id'), keyId)
                    .then(() => {
                        // Remove from local array
                        this.apiKeys = this.apiKeys.filter(k => k.id !== keyId);
                        // Update the DOM without re-rendering (to preserve the key modal if open)
                        this.updateKeyList();
                    })
                    .catch(err => {
                        this.ui.generalError.text(err.message).show();
                    });
            }
        }
    },

    initialize: function () {
        this.apiKeys = [];
        this.isLoaded = false;
    },

    templateContext: function () {
        return {
            apiKeys: this.apiKeys || []
        };
    },

    onRender: function () {
        this.ui.generalError.hide();
        this.ui.newKeyModal.hide();

        // Only load API keys on first render
        if (!this.isLoaded) {
            this.loadApiKeys();
        }
    },

    loadApiKeys: function () {
        App.Api.Users.getApiKeys(this.model.get('id'))
            .then(response => {
                this.apiKeys = response;
                this.isLoaded = true;
                this.render();
            })
            .catch(err => {
                this.ui.generalError.text(err.message).show();
            });
    },

    updateKeyList: function () {
        // Update the table content without full re-render
        let html = '';
        if (this.apiKeys && this.apiKeys.length > 0) {
            html = '<table class="table table-striped"><thead><tr>' +
                '<th>Name</th><th>Created</th><th>Last Used</th><th>Expires</th><th>Actions</th>' +
                '</tr></thead><tbody>';

            this.apiKeys.forEach(key => {
                let createdDate = new Date(key.created_on).toLocaleDateString();
                let lastUsed = key.last_used_on ? new Date(key.last_used_on).toLocaleDateString() : 'Never';
                let expires = key.expires_on ? new Date(key.expires_on).toLocaleDateString() : 'Never';

                html += '<tr>' +
                    '<td>' + key.name + '</td>' +
                    '<td>' + createdDate + '</td>' +
                    '<td>' + lastUsed + '</td>' +
                    '<td>' + expires + '</td>' +
                    '<td><button type="button" class="btn btn-sm btn-danger delete-key" data-key-id="' + key.id + '" data-key-name="' + key.name + '">Delete</button></td>' +
                    '</tr>';
            });

            html += '</tbody></table>';
        } else {
            html = '<p class="text-muted">No API keys found. Create one above to get started.</p>';
        }

        this.ui.list.html(html);
    }
});
