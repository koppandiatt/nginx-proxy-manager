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
                    // Show the new key (only time it will be visible)
                    this.ui.newKeyValue.val(result.key);
                    this.ui.newKeyModal.show();
                    this.ui.keyName.val('');
                    this.loadApiKeys();
                    this.ui.buttons.prop('disabled', false).removeClass('btn-disabled');
                })
                .catch(err => {
                    this.ui.generalError.text(err.message).show();
                    this.ui.buttons.prop('disabled', false).removeClass('btn-disabled');
                });
        },

        'click @ui.copyKey': function (e) {
            e.preventDefault();
            this.ui.newKeyValue[0].select();
            document.execCommand('copy');
            this.ui.copyKey.text('Copied!');
            setTimeout(() => {
                this.ui.copyKey.text('Copy to Clipboard');
            }, 2000);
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
                        this.loadApiKeys();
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
    }
});
