from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("departments", "0011_seniorzipbundle_knowledgeresource_zip_bundle"),
    ]

    operations = [
        migrations.AddField(
            model_name="consultationslot",
            name="is_active",
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name="consultationslot",
            name="cancelled_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name="consultationbooking",
            name="status",
            field=models.CharField(
                choices=[
                    ("PENDING", "Pending Teacher Approval"),
                    ("APPROVED", "Approved"),
                    ("REJECTED", "Rejected"),
                    ("CANCELLED", "Canceled by Teacher"),
                ],
                default="PENDING",
                max_length=15,
            ),
        ),
    ]
